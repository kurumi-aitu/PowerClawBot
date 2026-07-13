/**
 * 服务器发布脚本
 *
 * 功能：
 *   1. 连接远程服务器，获取服务器架构和平台信息
 *   2. 根据服务器信息调用 release.js 编译对应平台的二进制文件
 *   3. 传输编译好的文件到目标服务器指定目录
 *
 * 配置来源: .ssh_env/ssh_publish_config.json
 *
 * 用法：
 *   node scripts/publish_server.js [options]
 *
 * 选项：
 *   --bg-only    只发布后台服务
 *   --skip-build 跳过编译步骤，直接上传已有的编译产物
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
const releaseScript = path.join(scriptsRoot, 'bg', 'release.js');
const publishDir = path.join(rootDir, 'publish', 'bg', 'release');
const webUiDistDir = path.join(rootDir, 'front', 'packages', 'web-ui', 'dist');

// ---------- 命令行参数定义 ----------
const optionDefs = [
  {
    name: 'bgOnly',
    aliases: ['--bg-only'],
    type: 'boolean',
    default: false,
    description: '只发布后台服务（bg/release 目录）'
  },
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

// ---------- 主流程 ----------
async function main() {
  section('服务器发布');

  const opts = parseArgs(optionDefs);
  const config = loadConfig(opts);

  log(`服务器: ${config.host}:${config.port}`, colors.blue);
  log(`用户名: ${config.username}`, colors.blue);
  log(`远程目录: ${config.serverDir}`, colors.blue);
  log(`应用名称: ${config.app}`, colors.blue);

  // 检查 ssh2 是否安装
  try {
    require.resolve('ssh2');
  } catch {
    error('缺少 ssh2 依赖');
    log('请运行: pnpm add -D ssh2 或 npm install --save-dev ssh2', colors.yellow);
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
    if (!opts.skipBuild) {
      step(`编译 ${serverPlatform}/${serverArch} 平台的二进制文件`);

      // 检查 release.js 是否存在
      if (!fs.existsSync(releaseScript)) {
        error(`发布脚本不存在: ${releaseScript}`);
        process.exit(1);
      }

      // 调用 release.js 编译指定平台
      const buildCmd = `node "${releaseScript}" -p ${serverPlatform} -a ${serverArch} --clean`;
      log(`执行编译命令: ${buildCmd}`, colors.yellow);

      try {
        execSync(buildCmd, { stdio: 'inherit', shell: true, cwd: rootDir });
        ok('编译完成');
      } catch (err) {
        error('编译失败');
        process.exit(1);
      }
    } else {
      warn('跳过编译步骤，使用已有的编译产物');
    }

    // 步骤3: 查找编译产物
    step('查找编译产物');

    const platformDir = platformMap[serverPlatform] || serverPlatform;
    const artifactDir = path.join(publishDir, platformDir);

    if (!fs.existsSync(artifactDir)) {
      error(`编译产物目录不存在: ${artifactDir}`);
      process.exit(1);
    }

    // 查找压缩包文件
    const files = fs.readdirSync(artifactDir);
    const archiveFile = files.find(f => f.endsWith('.tar.gz') || f.endsWith('.zip'));

    if (!archiveFile) {
      error('未找到编译产物压缩包');
      process.exit(1);
    }

    const archivePath = path.join(artifactDir, archiveFile);
    const archiveSize = (fs.statSync(archivePath).size / 1024 / 1024).toFixed(2);
    ok(`找到编译产物: ${archiveFile} (${archiveSize} MB)`);

    // 步骤4: 传输文件到服务器
    step('传输文件到服务器');

    const sftp = await getSFTP(conn);

    // 创建远程目录
    await execRemote(conn, `mkdir -p "${config.serverDir}"`);

    // 上传压缩包
    const remoteArchivePath = path.posix.join(config.serverDir, archiveFile);
    log(`上传: ${archiveFile} -> ${remoteArchivePath}`, colors.cyan);

    await uploadFile(sftp, archivePath, remoteArchivePath);
    ok('后台程序上传完成');

    // 上传前端 dist 目录
    step('上传前端资源文件');
    const remoteDistDir = path.posix.join(config.serverDir, 'dist');
    await uploadDirectory(sftp, conn, webUiDistDir, remoteDistDir, '前端资源');

    // 解压文件到服务器
    step('在服务器上解压文件');
    await extractRemoteFile(conn, config.serverDir, archiveFile);

    // 关闭 SFTP
    sftp.end();

    // 步骤5: 检查并重启服务
    step('检查服务状态');
    await startRemoteService(conn, config.serverDir, config.app);

    section('发布完成');
    log(`\n服务器: ${config.host}:${config.port}`, colors.bright);
    log(`远程目录: ${config.serverDir}`, colors.bright);
    log(`平台: ${serverPlatform}/${serverArch}`, colors.bright);

  } finally {
    conn.end();
  }
}

main().catch((err) => {
  error(`发布失败: ${err.message}`);
  process.exit(1);
});
