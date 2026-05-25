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
const { Client } = require('ssh2');

// ---------- 日志工具 ----------
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
};

function log(msg, color = colors.reset) {
  console.log(`${color}${msg}${colors.reset}`);
}

function section(title) {
  log(`\n========================================`, colors.bright);
  log(`  ${title}`, colors.bright + colors.cyan);
  log(`========================================`, colors.bright);
}

function step(desc) {
  log(`\n→ ${desc}`, colors.blue);
}

function ok(desc) {
  log(`  ✓ ${desc}`, colors.green);
}

function warn(desc) {
  log(`  ⚠ ${desc}`, colors.yellow);
}

function error(desc) {
  log(`  ✗ ${desc}`, colors.red);
}

// ---------- 路径常量 ----------
const rootDir = path.resolve(__dirname, '../../');
const scriptsRoot = path.resolve(rootDir, 'scripts');
const sshEnvDir = path.join(rootDir, '.ssh_env');
const releaseScript = path.join(scriptsRoot, 'bg', 'release.js');
const publishDir = path.join(rootDir, 'publish', 'bg', 'release');
const webUiDistDir = path.join(rootDir, 'front', 'packages', 'web-ui', 'dist');

// 平台目录名映射（与 release.js 保持一致）
const platformMap = {
  windows: 'win',
  linux: 'linux',
  darwin: 'mac',
};


// ---------- 命令行参数解析 ----------
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    bgOnly: false,
    skipBuild: false,
    config: null, // 指定配置文件名称（不含 .json 后缀）
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--bg-only') {
      opts.bgOnly = true;
    } else if (arg === '--skip-build') {
      opts.skipBuild = true;
    } else if (arg === '--config' || arg === '-c') {
      opts.config = args[++i];
    } else if (arg.startsWith('--config=')) {
      opts.config = arg.slice('--config='.length);
    } else if (arg === '--help' || arg === '-h') {
      showHelp();
      process.exit(0);
    }
  }

  return opts;
}

function showHelp() {
  log('服务器发布脚本', colors.bright);
  log('');
  log('用法: node scripts/publish_server.js [options]', colors.cyan);
  log('');
  log('功能:', colors.bright);
  log('  1. 连接远程服务器，获取服务器架构和平台信息');
  log('  2. 根据服务器信息调用 release.js 编译对应平台的二进制文件');
  log('  3. 传输编译好的文件到目标服务器指定目录');
  log('');
  log('选项:', colors.bright);
  log('  --config, -c  指定配置文件名称（不含 .json 后缀，从 .ssh_env/ 目录查找）');
  log('                示例: --config prod 使用 .ssh_env/prod.json');
  log('                默认使用 .ssh_env/ssh_publish_config.json');
  log('  --bg-only     只发布后台服务（bg/release 目录）');
  log('  --skip-build  跳过编译步骤，直接上传已有的编译产物');
  log('  --help, -h    显示帮助信息');
  log('');
  // 列出可用的配置文件
  if (fs.existsSync(sshEnvDir)) {
    const cfgFiles = fs.readdirSync(sshEnvDir).filter(f => f.endsWith('.json'));
    if (cfgFiles.length > 0) {
      log('可用配置文件:', colors.bright);
      cfgFiles.forEach(f => log(`  - ${f.replace('.json', '')}`, colors.cyan));
    }
  }
}

// ---------- 配置加载 ----------
function loadConfig(opts) {
  // 解析配置文件路径
  let configPath;
  if (opts.config) {
    // 去掉用户可能误带的 .json 后缀，统一处理
    const name = opts.config.replace(/\.json$/, '');
    configPath = path.join(sshEnvDir, `${name}.json`);

    if (!fs.existsSync(configPath)) {
      error(`配置文件不存在: ${configPath}`);
      // 列出目录中现有的配置文件供参考
      if (fs.existsSync(sshEnvDir)) {
        const available = fs.readdirSync(sshEnvDir).filter(f => f.endsWith('.json'));
        if (available.length > 0) {
          log('可用配置文件:', colors.yellow);
          available.forEach(f => log(`  - ${f.replace('.json', '')}`, colors.yellow));
        }
      }
      process.exit(1);
    }
  } else {
    configPath = path.join(sshEnvDir, 'ssh_publish_config.json');
    if (!fs.existsSync(configPath)) {
      error(`默认配置文件不存在: ${configPath}`);
      log('请使用 --config <名称> 指定配置文件，或创建默认配置文件', colors.yellow);
      process.exit(1);
    }
  }

  log(`使用配置文件: ${path.relative(rootDir, configPath)}`, colors.cyan);

  let config;
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } catch (err) {
    error(`配置文件解析失败: ${err.message}`);
    process.exit(1);
  }

  // 验证必填字段
  const requiredFields = ['host', 'username', 'serverDir', 'app'];
  for (const field of requiredFields) {
    if (!config[field]) {
      error(`配置错误: 缺少必填字段 ${field}`);
      process.exit(1);
    }
  }

  if (!config.password && !config.publicKeyPath) {
    error('配置错误: 需要 password 或 publicKeyPath 之一');
    process.exit(1);
  }

  // 设置默认值
  config.port = config.port || 22;

  return config;
}

// ---------- SSH 工具函数 ----------
function connectSSH(config) {
  return new Promise((resolve, reject) => {
    const conn = new Client();

    const connConfig = {
      host: config.host,
      port: config.port,
      username: config.username,
      readyTimeout: 30000,
    };

    if (config.publicKeyPath) {
      // 优先使用密钥登录（ssh2 需要私钥，所以这里读取私钥文件）
      const privateKeyPath = config.publicKeyPath.replace('.pub', '');
      if (fs.existsSync(privateKeyPath)) {
        connConfig.privateKey = fs.readFileSync(privateKeyPath);
        if (config.passphrase) {
          connConfig.passphrase = config.passphrase;
        }
        log(`使用私钥登录: ${privateKeyPath}`, colors.cyan);
      } else {
        warn(`私钥文件不存在 ${privateKeyPath}，尝试使用密码`);
        connConfig.password = config.password;
      }
    } else {
      connConfig.password = config.password;
      log('使用密码登录', colors.cyan);
    }

    conn
      .on('ready', () => {
        ok('SSH 连接成功');
        resolve(conn);
      })
      .on('error', (err) => {
        reject(new Error(`SSH 连接失败: ${err.message}`));
      })
      .connect(connConfig);
  });
}

// 执行远程命令（静默模式，不输出到控制台）
function execRemoteSilent(conn, command) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) {
        reject(err);
        return;
      }

      let stdout = '';
      let stderr = '';

      stream
        .on('close', (code) => {
          resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() });
        })
        .on('data', (data) => {
          stdout += data.toString();
        })
        .stderr.on('data', (data) => {
          stderr += data.toString();
        });
    });
  });
}

// 执行远程命令（输出到控制台）
function execRemote(conn, command) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) {
        reject(err);
        return;
      }

      let stdout = '';
      let stderr = '';

      stream
        .on('close', (code) => {
          resolve({ code, stdout, stderr });
        })
        .on('data', (data) => {
          stdout += data.toString();
          process.stdout.write(data);
        })
        .stderr.on('data', (data) => {
          stderr += data.toString();
          process.stderr.write(data);
        });
    });
  });
}

// 创建远程目录
function mkdirRemote(sftp, dir) {
  return new Promise((resolve, reject) => {
    sftp.mkdir(dir, (err) => {
      if (err && err.code !== 4) {
        // code 4 通常是目录已存在
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

// 上传单个文件
function uploadFile(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(localPath, remotePath, (err) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

// 收集本地文件列表
function collectFiles(dir, basePath = '') {
  const files = [];
  const entries = fs.readdirSync(dir);

  for (const entry of entries) {
    const fullPath = path.join(dir, entry);
    const relativePath = path.posix.join(basePath, entry);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      files.push({ type: 'dir', local: fullPath, remote: relativePath });
      files.push(...collectFiles(fullPath, relativePath));
    } else {
      files.push({ type: 'file', local: fullPath, remote: relativePath, size: stat.size });
    }
  }

  return files;
}

// ---------- 主流程 ----------
async function main() {
  section('服务器发布');

  const opts = parseArgs();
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

    const sftp = await new Promise((resolve, reject) => {
      conn.sftp((err, sftp) => {
        if (err) reject(err);
        else resolve(sftp);
      });
    });

    // 创建远程目录
    await execRemote(conn, `mkdir -p "${config.serverDir}"`);

    // 上传压缩包
    const remoteArchivePath = path.posix.join(config.serverDir, archiveFile);
    log(`上传: ${archiveFile} -> ${remoteArchivePath}`, colors.cyan);

    await uploadFile(sftp, archivePath, remoteArchivePath);
    ok('后台程序上传完成');

    // 上传前端 dist 目录
    step('上传前端资源文件');

    if (!fs.existsSync(webUiDistDir)) {
      warn(`前端 dist 目录不存在: ${webUiDistDir}`);
      warn('跳过前端资源上传');
    } else {
      const webUiFiles = collectFiles(webUiDistDir);
      const webUiDirs = webUiFiles.filter(f => f.type === 'dir');
      const webUiFileList = webUiFiles.filter(f => f.type === 'file');
      const webUiTotalSize = webUiFileList.reduce((sum, f) => sum + f.size, 0);

      log(`前端文件数: ${webUiFileList.length}`, colors.cyan);
      log(`前端总大小: ${(webUiTotalSize / 1024 / 1024).toFixed(2)} MB`, colors.cyan);

      // 创建远程 dist 目录
      const remoteDistDir = path.posix.join(config.serverDir, 'dist');
      await execRemote(conn, `mkdir -p "${remoteDistDir}"`);

      // 创建子目录
      for (const dir of webUiDirs) {
        const remoteDirPath = path.posix.join(remoteDistDir, dir.remote);
        await mkdirRemote(sftp, remoteDirPath).catch(() => {});
      }

      // 上传前端文件
      let webUiUploaded = 0;
      for (const file of webUiFileList) {
        const remotePath = path.posix.join(remoteDistDir, file.remote);
        await uploadFile(sftp, file.local, remotePath);
        webUiUploaded++;

        if (webUiUploaded % 50 === 0 || webUiUploaded === webUiFileList.length) {
          const percent = ((webUiUploaded / webUiFileList.length) * 100).toFixed(1);
          process.stdout.write(`\r  前端上传进度: ${webUiUploaded}/${webUiFileList.length} (${percent}%)`);
        }
      }
      log('');
      ok('前端资源上传完成');
    }

    // 解压文件到服务器
    step('在服务器上解压文件');

    const ext = archiveFile.endsWith('.zip') ? 'zip' : 'tar.gz';
    let extractCmd;

    if (ext === 'tar.gz') {
      extractCmd = `cd "${config.serverDir}" && tar -xzf "${archiveFile}" && rm -f "${archiveFile}"`;
    } else {
      extractCmd = `cd "${config.serverDir}" && unzip -o "${archiveFile}" && rm -f "${archiveFile}"`;
    }

    const extractResult = await execRemote(conn, extractCmd);
    if (extractResult.code === 0) {
      ok('解压完成');
    } else {
      error('解压失败');
      log(extractResult.stderr, colors.red);
    }

    // 关闭 SFTP
    sftp.end();

    // 步骤5: 检查并重启服务
    step('检查服务状态');

    const binaryPath = path.posix.join(config.serverDir, config.app);
    const logPath = path.posix.join(config.serverDir, `${config.app}.log`);

    // 检测进程是否存在
    const checkResult = await execRemote(conn, `pgrep -x "${config.app}"`);

    if (checkResult.code === 0 && checkResult.stdout) {
      // 进程存在，杀死进程
      log(`进程 ${config.app} 正在运行 (PID: ${checkResult.stdout})，正在停止...`, colors.yellow);
      await execRemote(conn, `pkill -x "${config.app}"`);
      // 等待进程完全停止
      await new Promise(resolve => setTimeout(resolve, 1000));
      ok('进程已停止');
    } else {
      log(`进程 ${config.app} 未运行`, colors.cyan);
    }

    // 赋予可执行权限
    step('设置可执行权限');
    await execRemote(conn, `chmod +x "${binaryPath}"`);
    ok('权限设置完成');

    // 后台启动服务
    // setsid 创建新会话让进程彻底脱离 SSH channel，避免 channel 无法关闭
    // execRemoteSilent 而非 execRemote，避免 stdout/stderr 监听也阻塞 channel
    step('启动服务');
    const startCmd = `sh -c 'cd "${config.serverDir}" && nohup ./${config.app} > "${logPath}" 2>&1 </dev/null &'`;
    await execRemoteSilent(conn, startCmd);
    log('启动命令已执行', colors.cyan);

    // 等待启动
    await new Promise(resolve => setTimeout(resolve, 2000));

    // 验证进程是否启动成功
    const verifyResult = await execRemote(conn, `pgrep -x "${config.app}"`);
    if (verifyResult.code === 0 && verifyResult.stdout) {
      ok(`服务启动成功 (PID: ${verifyResult.stdout})`);
      log(`日志文件: ${logPath}`, colors.cyan);
    } else {
      error('服务启动失败，请检查日志');
      log(`查看日志: cat "${logPath}"`, colors.yellow);
    }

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
