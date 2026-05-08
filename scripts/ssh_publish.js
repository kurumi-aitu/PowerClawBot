/**
 * SSH 发布脚本
 *
 * 将 publish/ 目录内容上传到服务器，并执行重启命令
 *
 * 配置来源: .ssh_env/ssh_publish_config.json
 * {
 *   "host": "服务器IP",
 *   "port": 22,
 *   "username": "用户名",
 *   "password": "密码",
 *   "publicKeyPath": "私钥路径（可选，优先于密码）",
 *   "passphrase": "私钥密码短语（私钥加密时需要）",
 *   "serverDir": "/远程/目标/目录",
 *   "app": "power-claw-bot"
 * }
 */

const fs = require('fs');
const path = require('path');
const { Client } = require('ssh2');
const { createReadStream } = require('fs');

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

// 项目根目录
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(rootDir, '.ssh_env', 'ssh_publish_config.json');
const publishDir = path.join(rootDir, 'publish');

// 检查 ssh2 是否安装
try {
  require.resolve('ssh2');
} catch {
  log('错误: 缺少 ssh2 依赖', colors.red);
  log('请运行: pnpm add -D ssh2 或 npm install --save-dev ssh2', colors.yellow);
  process.exit(1);
}

// 读取配置文件
function loadConfig() {
  if (!fs.existsSync(configPath)) {
    log(`配置文件不存在: ${configPath}`, colors.red);
    process.exit(1);
  }

  let config;
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } catch (err) {
    log(`配置文件解析失败: ${err.message}`, colors.red);
    process.exit(1);
  }

  // 验证必填字段
  if (!config.host) {
    log('配置错误: 缺少 host', colors.red);
    process.exit(1);
  }
  if (!config.username) {
    log('配置错误: 缺少 username', colors.red);
    process.exit(1);
  }
  if (!config.password && !config.publicKeyPath) {
    log('配置错误: 需要 password 或 publicKeyPath 之一', colors.red);
    process.exit(1);
  }
  if (!config.serverDir) {
    log('配置错误: 缺少 serverDir', colors.red);
    process.exit(1);
  }
  if (!config.app) {
    log('配置错误: 缺少 app', colors.red);
    process.exit(1);
  }

  // 设置默认值
  config.port = config.port || 22;

  return config;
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

// 连接 SSH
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
        log(`警告: 私钥文件不存在 ${privateKeyPath}，尝试使用密码`, colors.yellow);
        connConfig.password = config.password;
      }
    } else {
      connConfig.password = config.password;
      log('使用密码登录', colors.cyan);
    }

    conn
      .on('ready', () => {
        log('SSH 连接成功', colors.green);
        resolve(conn);
      })
      .on('error', (err) => {
        reject(new Error(`SSH 连接失败: ${err.message}`));
      })
      .connect(connConfig);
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

// 执行远程命令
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

async function main() {
  log('\n========================================', colors.bright);
  log('  Power Claw Bot SSH 发布', colors.bright);
  log('========================================\n', colors.bright);

  // 检查 publish 目录
  if (!fs.existsSync(publishDir)) {
    log('publish 目录不存在，请先运行打包脚本', colors.red);
    log('pnpm run pack', colors.yellow);
    process.exit(1);
  }

  const config = loadConfig();

  log(`服务器: ${config.host}:${config.port}`, colors.blue);
  log(`用户名: ${config.username}`, colors.blue);
  log(`远程目录: ${config.serverDir}`, colors.blue);
  log(`应用名称: ${config.app}`, colors.blue);
  log('');

  // 收集文件
  log('扫描本地文件...', colors.blue);
  const files = collectFiles(publishDir);
  const dirs = files.filter((f) => f.type === 'dir');
  const fileList = files.filter((f) => f.type === 'file');
  const totalSize = fileList.reduce((sum, f) => sum + f.size, 0);

  log(`目录数: ${dirs.length}`, colors.cyan);
  log(`文件数: ${fileList.length}`, colors.cyan);
  log(`总大小: ${(totalSize / 1024 / 1024).toFixed(2)} MB`, colors.cyan);
  log('');

  // 连接服务器
  const conn = await connectSSH(config);

  try {
    // 获取 SFTP 会话
    const sftp = await new Promise((resolve, reject) => {
      conn.sftp((err, sftp) => {
        if (err) reject(err);
        else resolve(sftp);
      });
    });

    // 创建远程目录（serverDir 用 mkdir -p 确保上级目录也创建）
    log('创建远程目录结构...', colors.blue);
    await execRemote(conn, `mkdir -p "${config.serverDir}"`);

    for (const dir of dirs) {
      const remoteDirPath = path.posix.join(config.serverDir, dir.remote);
      await mkdirRemote(sftp, remoteDirPath).catch(() => {});
    }
    log('✓ 远程目录创建完成', colors.green);

    // 上传文件
    log('\n开始上传文件...', colors.blue);
    let uploaded = 0;
    let uploadedBytes = 0;
    const startTime = Date.now();

    for (const file of fileList) {
      const remotePath = path.posix.join(config.serverDir, file.remote);
      await uploadFile(sftp, file.local, remotePath);
      uploaded++;
      uploadedBytes += file.size;

      if (uploaded % 50 === 0 || uploaded === fileList.length) {
        const percent = ((uploaded / fileList.length) * 100).toFixed(1);
        const mb = (uploadedBytes / 1024 / 1024).toFixed(2);
        process.stdout.write(
          `\r  进度: ${uploaded}/${fileList.length} (${percent}%) - ${mb} MB`
        );
      }
    }

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    log(`\n✓ 上传完成 (${duration}s)`, colors.green);

    // 关闭 SFTP
    sftp.end();

    // 检查 PM2 进程状态并启动或 reload
    log('\n检查 PM2 进程状态...', colors.blue);
    log('----------------------------------------', colors.cyan);
    const checkResult = await execRemote(conn, `pm2 describe ${config.app}`);
    log('----------------------------------------', colors.cyan);

    if (checkResult.code !== 0) {
      log(`应用 ${config.app} 未运行，执行启动...`, colors.yellow);
      log('----------------------------------------', colors.cyan);
      const startResult = await execRemote(
        conn,
        `cd "${config.serverDir}" && pm2 start ecosystem.config.cjs`
      );
      log('----------------------------------------', colors.cyan);
      if (startResult.code === 0) {
        log('✓ 应用启动成功', colors.green);
      } else {
        log(`✗ 启动失败 (exit ${startResult.code})`, colors.red);
      }
    } else {
      log(`应用 ${config.app} 正在运行，执行 reload...`, colors.blue);
      log('----------------------------------------', colors.cyan);
      const reloadResult = await execRemote(conn, `pm2 reload ${config.app}`);
      log('----------------------------------------', colors.cyan);
      if (reloadResult.code === 0) {
        log('✓ 应用 reload 成功', colors.green);
      } else {
        log(`✗ reload 失败 (exit ${reloadResult.code})`, colors.red);
      }
    }

    log('\n========================================', colors.bright);
    log('  ✓ 发布完成！', colors.green + colors.bright);
    log('========================================\n', colors.bright);
  } finally {
    conn.end();
  }
}

main().catch((err) => {
  log(`\n✗ 发布失败: ${err.message}`, colors.red);
  process.exit(1);
});
