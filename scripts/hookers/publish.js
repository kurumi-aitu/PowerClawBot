/**
 * Hook 模块发布脚本
 *
 * 功能：
 *   1. 连接远程服务器，获取服务器架构信息
 *   2. 根据服务器架构交叉编译 hook 模块
 *   3. 上传编译后的程序和配置文件到服务器
 *
 * 用法：
 *   node scripts/hookers/publish.js [options]
 *
 * 选项：
 *   -c <名称>      指定配置文件名称（从 .ssh_env/<名称>.json 读取）
 *   -a             同时上传程序和配置文件（默认只上传程序）
 *   --skip-build   跳过编译步骤，直接上传已有的编译产物
 *   --help, -h     显示帮助信息
 *
 * 示例：
 *   node scripts/hookers/publish.js -c prod
 *   node scripts/hookers/publish.js -c prod -a
 *   node scripts/hookers/publish.js -c prod --skip-build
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
const hookersSrcDir = path.join(rootDir, 'hookers');
const sshEnvDir = path.join(rootDir, '.ssh_env');

// ---------- 命令行参数解析 ----------
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    config: null,
    uploadAll: false,
    skipBuild: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-c') {
      opts.config = args[++i];
    } else if (arg === '-a') {
      opts.uploadAll = true;
    } else if (arg === '--skip-build') {
      opts.skipBuild = true;
    } else if (arg === '--help' || arg === '-h') {
      showHelp();
      process.exit(0);
    }
  }

  return opts;
}

function showHelp() {
  log('Hook 模块发布脚本', colors.bright);
  log('');
  log('用法: node scripts/hookers/publish.js [options]', colors.cyan);
  log('');
  log('选项:', colors.bright);
  log('  -c <名称>      指定配置文件名称（从 .ssh_env/<名称>.json 读取）', colors.cyan);
  log('  -a             同时上传程序和配置文件（默认只上传程序）', colors.cyan);
  log('  --skip-build   跳过编译步骤，直接上传已有的编译产物', colors.cyan);
  log('  --help, -h     显示帮助信息', colors.cyan);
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
  if (!opts.config) {
    error('请使用 -c <名称> 指定配置文件');
    process.exit(1);
  }

  const name = opts.config.replace(/\.json$/, '');
  const configPath = path.join(sshEnvDir, `${name}.json`);

  if (!fs.existsSync(configPath)) {
    error(`配置文件不存在: ${configPath}`);
    if (fs.existsSync(sshEnvDir)) {
      const available = fs.readdirSync(sshEnvDir).filter(f => f.endsWith('.json'));
      if (available.length > 0) {
        log('可用配置文件:', colors.yellow);
        available.forEach(f => log(`  - ${f.replace('.json', '')}`, colors.yellow));
      }
    }
    process.exit(1);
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
  const requiredFields = ['host', 'username', 'hooksDir'];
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

// ---------- 模块发现 ----------
function findGoModFiles(dir, results = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      findGoModFiles(fullPath, results);
    } else if (entry.name === 'go.mod') {
      results.push(fullPath);
    }
  }

  return results;
}

function discoverModules() {
  if (!fs.existsSync(hookersSrcDir)) {
    return [];
  }

  const goModFiles = findGoModFiles(hookersSrcDir);
  const modules = [];

  for (const goModPath of goModFiles) {
    const moduleDir = path.dirname(goModPath);
    const hookYamlPath = path.join(moduleDir, 'hook.yaml');
    const mainGoPath = path.join(moduleDir, 'main.go');

    const hasHookYaml = fs.existsSync(hookYamlPath);
    const hasMainGo = fs.existsSync(mainGoPath);

    // 读取 hook.yaml 获取模块类型和分类
    let hookType = 'library';
    let hookCategory = '';
    if (hasHookYaml) {
      try {
        const yamlContent = fs.readFileSync(hookYamlPath, 'utf-8');
        const typeMatch = yamlContent.match(/hookType:\s*(\S+)/);
        if (typeMatch) {
          hookType = typeMatch[1];
        }
        const categoryMatch = yamlContent.match(/hookCategory:\s*(\S+)/);
        if (categoryMatch) {
          hookCategory = categoryMatch[1];
        }
      } catch {
        // 忽略解析错误
      }
    }

    // 确定模块类型：有 main.go 或 hookType 为 grpc 则为可执行文件
    const isExecutable = hasMainGo || hookType === 'grpc';
    const moduleType = isExecutable ? hookType : 'library';

    // 使用目录名作为模块名
    const moduleName = path.basename(moduleDir);

    // 只处理可执行模块（grpc 类型）
    if (moduleType === 'grpc') {
      modules.push({
        name: moduleName,
        dir: moduleDir,
        goModPath,
        hookYamlPath,
        hasMainGo,
        hasHookYaml,
        hookType,
        hookCategory,
        moduleType,
      });
    }
  }

  return modules;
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

// 上传单个文件
function uploadFile(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(localPath, remotePath, (err) => {
      if (err) {
        // 构建详细的错误信息
        const detail = [
          `上传失败: ${err.message}`,
          `  本地路径: ${localPath}`,
          `  远程路径: ${remotePath}`,
          `  错误码: ${err.code || 'N/A'}`,
          `  错误级别: ${err.level || 'N/A'}`,
        ].join('\n');
        reject(new Error(detail));
      } else {
        resolve();
      }
    });
  });
}

// ---------- 交叉编译 ----------
function buildModule(module, goos, goarch) {
  const execName = goos === 'windows' ? `${module.name}.exe` : module.name;
  const outputPath = path.join(rootDir, 'publish', 'hooks', module.hookCategory || 'uncategorized', module.name, execName);

  // 确保输出目录存在
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  step(`编译 ${module.name} (${goos}/${goarch})`);

  try {
    // 下载依赖
    execSync('go mod download', {
      cwd: module.dir,
      stdio: 'pipe',
      shell: true,
    });

    // 交叉编译
    const env = {
      ...process.env,
      GOOS: goos,
      GOARCH: goarch,
      CGO_ENABLED: '0',
    };

    execSync(`go build -o "${outputPath}" .`, {
      cwd: module.dir,
      stdio: 'pipe',
      shell: true,
      env,
    });

    const stat = fs.statSync(outputPath);
    const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
    ok(`编译成功: ${execName} (${sizeMB} MB)`);

    // 复制 hook.yaml
    if (module.hasHookYaml) {
      const destYaml = path.join(outputDir, 'hook.yaml');
      fs.copyFileSync(module.hookYamlPath, destYaml);
      ok('已复制 hook.yaml');
    }

    return outputPath;
  } catch (err) {
    error(`编译失败: ${err.message}`);
    return null;
  }
}

// ---------- 主流程 ----------
async function main() {
  section('Hook 模块发布');

  const opts = parseArgs();
  const config = loadConfig(opts);

  log(`服务器: ${config.host}:${config.port}`, colors.blue);
  log(`用户名: ${config.username}`, colors.blue);
  log(`Hook 目录: ${config.hooksDir}`, colors.blue);
  log(`上传模式: ${opts.uploadAll ? '程序 + 配置' : '仅程序'}`, colors.blue);

  // 检查 ssh2 是否安装
  try {
    require.resolve('ssh2');
  } catch {
    error('缺少 ssh2 依赖');
    log('请运行: pnpm add -D ssh2 或 npm install --save-dev ssh2', colors.yellow);
    process.exit(1);
  }

  // 发现模块
  step('扫描模块目录');
  const allModules = discoverModules();

  if (allModules.length === 0) {
    warn('未发现任何可发布的 gRPC 模块');
    process.exit(0);
  }

  ok(`发现 ${allModules.length} 个 gRPC 模块`);
  allModules.forEach(m => {
    log(`  - ${m.hookCategory}/${m.name}`, colors.cyan);
  });

  // 连接服务器
  step('连接远程服务器');
  const conn = await connectSSH(config);

  try {
    // 获取服务器架构信息
    step('获取服务器架构信息');

    const unameResult = await execRemote(conn, 'uname -s');
    if (unameResult.code !== 0) {
      error('无法获取服务器系统信息');
      process.exit(1);
    }

    const osName = unameResult.stdout.trim().toLowerCase();
    const goos = osName === 'darwin' ? 'darwin' : osName === 'windows' ? 'windows' : 'linux';

    const archResult = await execRemote(conn, 'uname -m');
    const archName = archResult.stdout.trim().toLowerCase();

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
    const goarch = archMap[archName] || 'amd64';

    ok(`服务器平台: ${goos}`);
    ok(`服务器架构: ${goarch} (原始: ${archName})`);

    // 编译模块
    const buildResults = [];

    if (!opts.skipBuild) {
      step('开始交叉编译');

      for (const module of allModules) {
        const outputPath = buildModule(module, goos, goarch);
        if (outputPath) {
          buildResults.push({ module, outputPath, success: true });
        } else {
          buildResults.push({ module, outputPath: null, success: false });
        }
      }

      const successCount = buildResults.filter(r => r.success).length;
      const failCount = buildResults.filter(r => !r.success).length;

      if (failCount > 0) {
        warn(`${failCount} 个模块编译失败，已跳过`);
      }
      ok(`${successCount} 个模块编译成功`);
    } else {
      warn('跳过编译步骤，使用已有的编译产物');

      // 查找已有的编译产物
      for (const module of allModules) {
        const execName = goos === 'windows' ? `${module.name}.exe` : module.name;
        const outputPath = path.join(rootDir, 'publish', 'hooks', module.hookCategory || 'uncategorized', module.name, execName);

        if (fs.existsSync(outputPath)) {
          buildResults.push({ module, outputPath, success: true });
        } else {
          warn(`未找到编译产物: ${module.name}`);
          buildResults.push({ module, outputPath: null, success: false });
        }
      }
    }

    // 上传文件
    step('上传文件到服务器');

    const sftp = await new Promise((resolve, reject) => {
      conn.sftp((err, sftp) => {
        if (err) reject(err);
        else resolve(sftp);
      });
    });

    // 检查远程目录权限
    step('检查远程目录权限');
    const checkResult = await execRemoteSilent(conn, `ls -la "${config.hooksDir}" 2>&1 || echo "目录不存在"; df -h "${config.hooksDir}" 2>/dev/null || df -h /root`);
    log(`目录状态:\n${checkResult.stdout}`, colors.cyan);

    const successfulBuilds = buildResults.filter(r => r.success);

    for (const { module, outputPath } of successfulBuilds) {
      const hookCategory = module.hookCategory || 'uncategorized';
      const remoteDir = path.posix.join(config.hooksDir, hookCategory, module.name);

      // 创建远程目录（使用 mkdir -p 递归创建）
      const mkdirResult = await execRemoteSilent(conn, `mkdir -p "${remoteDir}" && chmod 755 "${remoteDir}"`);
      if (mkdirResult.code !== 0) {
        error(`创建远程目录失败: ${remoteDir}`);
        error(`  stderr: ${mkdirResult.stderr}`);
        continue;
      }

      // 确保父目录有写权限
      await execRemoteSilent(conn, `chmod 755 "${path.posix.dirname(remoteDir)}"`);

      // 验证目录创建成功
      const verifyResult = await execRemoteSilent(conn, `ls -la "${remoteDir}" 2>&1`);
      log(`目录验证: ${verifyResult.stdout}`, colors.cyan);

      // 上传程序
      const execName = path.basename(outputPath);
      const remoteExecPath = path.posix.join(remoteDir, execName);
      log(`上传: ${hookCategory}/${module.name}/${execName}`, colors.cyan);

      // 删除旧文件（如果存在）
      const rmResult = await execRemoteSilent(conn, `rm -f "${remoteExecPath}" 2>&1`);
      if (rmResult.code !== 0) {
        warn(`删除旧文件失败: ${rmResult.stderr}`);
      }

      try {
        await uploadFile(sftp, outputPath, remoteExecPath);
        ok(`程序上传完成: ${execName}`);
      } catch (err) {
        error(err.message);
        continue;
      }

      // 上传配置文件（如果指定了 -a）
      if (opts.uploadAll && module.hasHookYaml) {
        const remoteYamlPath = path.posix.join(remoteDir, 'hook.yaml');
        log(`上传: ${hookCategory}/${module.name}/hook.yaml`, colors.cyan);

        // 删除旧文件（如果存在）
        const rmYamlResult = await execRemoteSilent(conn, `rm -f "${remoteYamlPath}" 2>&1`);
        if (rmYamlResult.code !== 0) {
          warn(`删除旧配置文件失败: ${rmYamlResult.stderr}`);
        }

        try {
          await uploadFile(sftp, module.hookYamlPath, remoteYamlPath);
          ok('配置上传完成: hook.yaml');
        } catch (err) {
          error(err.message);
        }
      }

      // 设置可执行权限
      const chmodResult = await execRemoteSilent(conn, `chmod +x "${remoteExecPath}"`);
      if (chmodResult.code !== 0) {
        warn(`设置可执行权限失败: ${remoteExecPath}`);
        warn(`  stderr: ${chmodResult.stderr}`);
      }
    }

    sftp.end();

    section('发布完成');
    log(`\n服务器: ${config.host}:${config.port}`, colors.bright);
    log(`Hook 目录: ${config.hooksDir}`, colors.bright);
    log(`平台: ${goos}/${goarch}`, colors.bright);
    log(`已上传: ${successfulBuilds.length} 个模块`, colors.bright);

  } finally {
    conn.end();
  }
}

main().catch((err) => {
  error(`发布失败: ${err.message}`);
  process.exit(1);
});
