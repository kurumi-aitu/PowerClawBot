/**
 * 服务器发布脚本共享工具模块
 *
 * 功能：
 *   1. 日志工具（颜色、格式化输出）
 *   2. 路径常量（项目根目录、脚本目录等）
 *   3. SSH 工具函数（连接、执行命令、上传文件等）
 *   4. 配置加载（从 .ssh_env 读取配置）
 *   5. 命令行参数解析
 */

'use strict';

const fs = require('fs');
const path = require('path');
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

// 平台目录名映射（与 release.js 保持一致）
const platformMap = {
  windows: 'win',
  linux: 'linux',
  darwin: 'mac',
};

// ---------- 命令行参数解析 ----------
function parseArgs(optionDefs = []) {
  const args = process.argv.slice(2);
  const opts = {};

  // 初始化默认值
  for (const def of optionDefs) {
    opts[def.name] = def.default !== undefined ? def.default : null;
  }

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--help' || arg === '-h') {
      showHelp(optionDefs);
      process.exit(0);
      continue;
    }

    // 匹配选项
    for (const def of optionDefs) {
      const matched = matchOption(arg, def);
      if (matched) {
        if (def.type === 'boolean') {
          opts[def.name] = true;
        } else {
          // 值类型：从下一个参数或等号后获取值
          if (matched.startsWith('--') && matched.includes('=')) {
            opts[def.name] = matched.split('=')[1];
          } else {
            opts[def.name] = args[++i] || def.default;
          }
        }
        break;
      }
    }
  }

  return opts;
}

function matchOption(arg, def) {
  // 匹配 --name=value 或 --name value 或 -n value
  for (const alias of def.aliases || []) {
    if (arg === alias || arg.startsWith(alias + '=')) {
      return arg;
    }
    // 匹配 -nvalue（无空格）
    if (alias.startsWith('-') && !alias.startsWith('--') && arg.startsWith(alias) && arg.length > alias.length) {
      return arg;
    }
  }
  return null;
}

function showHelp(optionDefs = []) {
  log('服务器发布脚本', colors.bright);
  log('');
  log('选项:', colors.bright);
  for (const def of optionDefs) {
    const aliases = (def.aliases || []).join(', ');
    const desc = def.description || '';
    const defaultVal = def.default !== undefined ? ` (默认: ${def.default})` : '';
    log(`  ${aliases.padEnd(20)} ${desc}${defaultVal}`, colors.cyan);
  }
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
  const requiredFields = ['host', 'username', 'serverDir'];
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

// 获取 SFTP 连接
function getSFTP(conn) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) reject(err);
      else resolve(sftp);
    });
  });
}

// 上传目录到远程
async function uploadDirectory(sftp, conn, localDir, remoteDir, dirName) {
  if (!fs.existsSync(localDir)) {
    warn(`${dirName} 目录不存在: ${localDir}`);
    warn(`跳过 ${dirName} 上传`);
    return;
  }

  const files = collectFiles(localDir);
  const dirs = files.filter(f => f.type === 'dir');
  const fileList = files.filter(f => f.type === 'file');
  const totalSize = fileList.reduce((sum, f) => sum + f.size, 0);

  log(`${dirName} 文件数: ${fileList.length}`, colors.cyan);
  log(`${dirName} 总大小: ${(totalSize / 1024 / 1024).toFixed(2)} MB`, colors.cyan);

  // 创建远程目录
  await execRemote(conn, `mkdir -p "${remoteDir}"`);

  // 创建子目录
  for (const dir of dirs) {
    const remoteDirPath = path.posix.join(remoteDir, dir.remote);
    await mkdirRemote(sftp, remoteDirPath).catch(() => {});
  }

  // 上传文件
  let uploaded = 0;
  for (const file of fileList) {
    const remotePath = path.posix.join(remoteDir, file.remote);
    await uploadFile(sftp, file.local, remotePath);
    uploaded++;

    if (uploaded % 50 === 0 || uploaded === fileList.length) {
      const percent = ((uploaded / fileList.length) * 100).toFixed(1);
      process.stdout.write(`\r  ${dirName} 上传进度: ${uploaded}/${fileList.length} (${percent}%)`);
    }
  }
  log('');
  ok(`${dirName} 上传完成`);
}

// 解压远程文件
async function extractRemoteFile(conn, serverDir, archiveFile) {
  const ext = archiveFile.endsWith('.zip') ? 'zip' : 'tar.gz';
  let extractCmd;

  if (ext === 'tar.gz') {
    extractCmd = `cd "${serverDir}" && tar -xzf "${archiveFile}" && rm -f "${archiveFile}"`;
  } else {
    extractCmd = `cd "${serverDir}" && unzip -o "${archiveFile}" && rm -f "${archiveFile}"`;
  }

  const extractResult = await execRemote(conn, extractCmd);
  if (extractResult.code === 0) {
    ok('解压完成');
  } else {
    error('解压失败');
    log(extractResult.stderr, colors.red);
  }
  return extractResult;
}

// 启动远程服务
async function startRemoteService(conn, serverDir, appName) {
  const binaryPath = path.posix.join(serverDir, appName);
  const logPath = path.posix.join(serverDir, `${appName}.log`);

  // 使用 pgrep -f 匹配完整命令行，避免进程名超过15字符限制
  const pgrepPattern = `"./${appName}"`;

  // 检测进程是否存在
  const checkResult = await execRemote(conn, `pgrep -f ${pgrepPattern}`);

  if (checkResult.code === 0 && checkResult.stdout) {
    // 进程存在，杀死进程
    const pids = checkResult.stdout.trim().split('\n').filter(Boolean);
    log(`进程 ${appName} 正在运行 (PID: ${pids.join(',')}），正在停止...`, colors.yellow);
    await execRemote(conn, `pkill -f ${pgrepPattern}`);
    // 等待进程完全停止
    await new Promise(resolve => setTimeout(resolve, 1000));
    ok('进程已停止');
  } else {
    log(`进程 ${appName} 未运行`, colors.cyan);
  }

  // 赋予可执行权限
  step('设置可执行权限');
  await execRemote(conn, `chmod +x "${binaryPath}"`);
  ok('权限设置完成');

  // 后台启动服务
  step('启动服务');
  const startCmd = `sh -c 'cd "${serverDir}" && nohup ./${appName} > "${logPath}" 2>&1 </dev/null &'`;
  await execRemoteSilent(conn, startCmd);
  log('启动命令已执行', colors.cyan);

  // 等待启动
  await new Promise(resolve => setTimeout(resolve, 2000));

  // 验证进程是否启动成功
  const verifyResult = await execRemote(conn, `pgrep -f ${pgrepPattern}`);
  if (verifyResult.code === 0 && verifyResult.stdout) {
    const pids = verifyResult.stdout.trim().split('\n').filter(Boolean);
    ok(`服务启动成功 (PID: ${pids.join(',')})`);
    log(`日志文件: ${logPath}`, colors.cyan);
  } else {
    error('服务启动失败，请检查日志');
    log(`查看日志: cat "${logPath}"`, colors.yellow);
  }
}

// ---------- 导出 ----------
module.exports = {
  // 日志工具
  colors,
  log,
  section,
  step,
  ok,
  warn,
  error,

  // 路径常量
  rootDir,
  scriptsRoot,
  sshEnvDir,
  platformMap,

  // 命令行参数解析
  parseArgs,
  showHelp,

  // 配置加载
  loadConfig,

  // SSH 工具函数
  connectSSH,
  execRemoteSilent,
  execRemote,
  mkdirRemote,
  uploadFile,
  collectFiles,
  getSFTP,
  uploadDirectory,
  extractRemoteFile,
  startRemoteService,
};