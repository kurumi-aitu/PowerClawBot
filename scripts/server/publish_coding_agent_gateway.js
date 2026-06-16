/**
 * Coding Agent Gateway 发布脚本
 *
 * 功能：
 *   1. 连接远程服务器，获取服务器架构和平台信息
 *   2. 根据服务器信息编译 coding_agent_gateway 项目
 *   3. 传输编译好的文件到目标服务器指定目录
 *   4. 启动服务
 *
 * 配置来源: .ssh_env/ssh_publish_config.json（或通过 --config 指定）
 *
 * 用法：
 *   node scripts/server/publish_coding_agent_gateway.js [options]
 *
 * 选项：
 *   --skip-build 跳过编译步骤，直接上传已有的编译产物
 *   --config, -c 指定配置文件名称（不含 .json 后缀）
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// 导入共享工具模块
const {
  colors,
  log,
  section,
  step,
  ok,
  warn,
  error,
  rootDir,
  scriptsRoot,
  sshEnvDir,
  platformMap,
  parseArgs,
  loadConfig,
  connectSSH,
  execRemoteSilent,
  execRemote,
  uploadFile,
  getSFTP,
  uploadDirectory,
  extractRemoteFile,
  startRemoteService,
} = require('./utils');

// ---------- 路径常量 ----------
const gatewayDir = path.join(rootDir, 'background', 'coding_agent_gateway');
const publishDir = path.join(rootDir, 'publish', 'coding_agent_gateway');
const codingAgentDistDir = path.join(rootDir, 'front', 'packages', 'coding-agent', 'dist');

// ---------- 命令行参数定义 ----------
const optionDefs = [
  {
    name: 'skipBuild',
    aliases: ['--skip-build'],
    type: 'boolean',
    default: false,
    description: '跳过编译步骤，直接上传已有的编译产物'
  },
  {
    name: 'config',
    aliases: ['--config', '-c'],
    type: 'string',
    default: null,
    description: '指定配置文件名称（不含 .json 后缀，从 .ssh_env/ 目录查找）'
  },
];

// ---------- 编译函数 ----------
function buildForPlatform(osName, arch) {
  const platformDir = platformMap[osName] || osName;

  // 输出目录: publish/coding_agent_gateway/<platform>/
  const outputDir = path.join(publishDir, platformDir);

  // 清理并创建输出目录
  if (fs.existsSync(outputDir)) {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
  fs.mkdirSync(outputDir, { recursive: true });

  // 文件扩展名
  const ext = osName === 'windows' ? '.exe' : '';
  const binaryName = 'coding_agent_gateway';
  const binaryPath = path.join(outputDir, `${binaryName}${ext}`);

  log(`\n  编译 ${osName}/${arch} -> publish/coding_agent_gateway/${platformDir}/`, colors.green);

  // 设置环境变量
  const env = Object.assign({}, process.env, {
    GOOS: osName,
    GOARCH: arch,
    CGO_ENABLED: '0',
  });

  // 编译参数
  const ldflags = '-s -w';

  // 编译
  const buildCmd = `go build -ldflags "${ldflags}" -o "${binaryPath}" .`;
  log(`  $ ${buildCmd}`, colors.yellow);

  try {
    execSync(buildCmd, { stdio: 'inherit', shell: true, cwd: gatewayDir, env });
    ok(`二进制文件: ${binaryPath}`);
  } catch (err) {
    error(`编译失败: ${osName}/${arch}`);
    return null;
  }

  // 复制配置文件（如果存在）
  const configSrc = path.join(gatewayDir, '.env');
  if (fs.existsSync(configSrc)) {
    fs.copyFileSync(configSrc, path.join(outputDir, '.env'));
    ok('已复制 .env 配置文件');
  }

  // 打包
  step('打包');
  const archiveExt = osName === 'windows' ? 'zip' : 'tar.gz';
  const archiveName = `${binaryName}-${platformDir}-${arch}.${archiveExt}`;
  const archivePath = path.join(outputDir, archiveName);

  if (archiveExt === 'zip') {
    // Windows zip 打包
    const zipCmd = `powershell -Command "Compress-Archive -Path '${outputDir}\\*' -DestinationPath '${archivePath}' -Force"`;
    try {
      execSync(zipCmd, { stdio: 'inherit', shell: true, cwd: outputDir });
    } catch (err) {
      error('zip 打包失败');
      return null;
    }
  } else {
    // Linux/macOS tar.gz 打包
    const tarCmd = `tar -czf "${archivePath}" -C "${outputDir}" .`;
    try {
      execSync(tarCmd, { stdio: 'inherit', shell: true, cwd: outputDir });
    } catch (err) {
      error('tar.gz 打包失败');
      return null;
    }
  }

  ok(`压缩包: ${archivePath}`);
  return archivePath;
}

// ---------- 主流程 ----------
async function main() {
  section('Coding Agent Gateway 发布');

  const opts = parseArgs(optionDefs);
  const config = loadConfig(opts);

  // 使用 codingAgentGatewayDir 字段，如果不存在则回退到 serverDir
  const deployDir = config.codingAgentGatewayDir || config.serverDir;
  if (!config.codingAgentGatewayDir) {
    warn('配置文件中未找到 codingAgentGatewayDir 字段，使用 serverDir 作为部署目录');
  }

  log(`服务器: ${config.host}:${config.port}`, colors.blue);
  log(`用户名: ${config.username}`, colors.blue);
  log(`部署目录: ${deployDir}`, colors.blue);
  log(`应用名称: coding_agent_gateway`, colors.blue);

  // 检查 ssh2 是否安装
  try {
    require.resolve('ssh2');
  } catch {
    error('缺少 ssh2 依赖');
    log('请运行: pnpm add -D ssh2 或 npm install --save-dev ssh2', colors.yellow);
    process.exit(1);
  }

  // 检查 coding_agent_gateway 目录是否存在
  if (!fs.existsSync(gatewayDir)) {
    error(`coding_agent_gateway 目录不存在: ${gatewayDir}`);
    process.exit(1);
  }

  // 连接服务器
  step('连接远程服务器');
  const conn = await connectSSH(config);

  try {
    // 步骤1: 获取服务器架构和平台信息
    step('获取服务器系统信息');

    const unameResult = await execRemote(conn, 'uname -s');
    if (unameResult.code !== 0) {
      error('无法获取服务器系统信息');
      process.exit(1);
    }

    const osName = unameResult.stdout.toLowerCase();
    const platformMapReverse = {
      linux: 'linux',
      darwin: 'darwin',
      windows: 'windows',
    };
    const serverPlatform = platformMapReverse[osName] || 'linux';

    const archResult = await execRemote(conn, 'uname -m');
    const archName = archResult.stdout.toLowerCase();

    // 映射架构名到 Go GOARCH
    const archMap = {
      x86_64: 'amd64',
      amd64: 'amd64',
      aarch64: 'arm64',
      arm64: 'arm64',
      armv7l: 'arm',
      i686: '386',
      i386: '386',
    };
    const serverArch = archMap[archName] || 'amd64';

    ok(`服务器平台: ${serverPlatform}`);
    ok(`服务器架构: ${serverArch} (原始: ${archName})`);

    // 步骤2: 编译对应平台的二进制文件
    let archivePath;
    if (!opts.skipBuild) {
      step(`编译 ${serverPlatform}/${serverArch} 平台的二进制文件`);

      archivePath = buildForPlatform(serverPlatform, serverArch);
      if (!archivePath) {
        error('编译失败');
        process.exit(1);
      }
      ok('编译完成');
    } else {
      warn('跳过编译步骤，使用已有的编译产物');

      // 查找已有的编译产物
      step('查找编译产物');
      const platformDir = platformMap[serverPlatform] || serverPlatform;
      const artifactDir = path.join(publishDir, platformDir);

      if (!fs.existsSync(artifactDir)) {
        error(`编译产物目录不存在: ${artifactDir}`);
        process.exit(1);
      }

      const files = fs.readdirSync(artifactDir);
      const archiveFile = files.find(f => f.endsWith('.tar.gz') || f.endsWith('.zip'));

      if (!archiveFile) {
        error('未找到编译产物压缩包');
        process.exit(1);
      }

      archivePath = path.join(artifactDir, archiveFile);
    }

    const archiveFile = path.basename(archivePath);
    const archiveSize = (fs.statSync(archivePath).size / 1024 / 1024).toFixed(2);
    ok(`找到编译产物: ${archiveFile} (${archiveSize} MB)`);

    // 步骤3: 传输文件到服务器
    step('传输文件到服务器');

    const sftp = await getSFTP(conn);

    // 创建远程目录
    await execRemote(conn, `mkdir -p "${deployDir}"`);

    // 上传压缩包
    const remoteArchivePath = path.posix.join(deployDir, archiveFile);
    log(`上传: ${archiveFile} -> ${remoteArchivePath}`, colors.cyan);

    await uploadFile(sftp, archivePath, remoteArchivePath);
    ok('压缩包上传完成');

    // 上传前端资源到 dist 目录（与 server.go 中的 mainDistPath 一致）
    step('上传前端资源文件');
    const remoteDistDir = path.posix.join(deployDir, 'dist');
    await uploadDirectory(sftp, conn, codingAgentDistDir, remoteDistDir, '前端资源');

    // 步骤4: 解压文件到服务器
    step('在服务器上解压文件');
    await extractRemoteFile(conn, deployDir, archiveFile);

    // 关闭 SFTP
    sftp.end();

    // 步骤5: 检查并重启服务
    step('检查服务状态');
    await startRemoteService(conn, deployDir, 'coding_agent_gateway');

    section('发布完成');
    log(`\n服务器: ${config.host}:${config.port}`, colors.bright);
    log(`部署目录: ${deployDir}`, colors.bright);
    log(`平台: ${serverPlatform}/${serverArch}`, colors.bright);

  } finally {
    conn.end();
  }
}

main().catch((err) => {
  error(`发布失败: ${err.message}`);
  process.exit(1);
});