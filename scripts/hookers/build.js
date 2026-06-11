/**
 * Hook 模块编译脚本
 *
 * 功能：
 *   1. 扫描 hookers/ 目录下的所有模块
 *   2. 根据模块类型选择编译方式：
 *      - goPlugin: 编译为 hook.so（需要 Linux/macOS）
 *      - grpc: 编译为可执行文件
 *      - 普通库: go build ./...
 *   3. 某个模块编译失败时跳过，继续编译其他模块
 *
 * 用法：
 *   node scripts/hookers/build.js [options]
 *
 * 选项：
 *   --name=<name>    只编译指定名称的模块（可多次指定）
 *   --output=<dir>   输出目录（默认 hooks/）
 *   --clean          编译前清理输出目录中的旧产物
 *   --list           列出所有可用的模块
 *   --help, -h       显示帮助信息
 *
 * 示例：
 *   node scripts/hookers/build.js                    # 编译所有模块
 *   node scripts/hookers/build.js --name=proto       # 编译指定模块
 *   node scripts/hookers/build.js --list             # 列出所有模块
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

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

// ---------- 命令行参数解析 ----------
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    names: [],
    output: null,
    clean: false,
    list: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--name=')) {
      opts.names.push(arg.slice('--name='.length));
    } else if (arg === '--name') {
      opts.names.push(args[++i]);
    } else if (arg.startsWith('--output=')) {
      opts.output = arg.slice('--output='.length);
    } else if (arg === '--output' || arg === '-o') {
      opts.output = args[++i];
    } else if (arg === '--clean') {
      opts.clean = true;
    } else if (arg === '--list') {
      opts.list = true;
    } else if (arg === '--help' || arg === '-h') {
      showHelp();
      process.exit(0);
    }
  }

  return opts;
}

function showHelp() {
  log('Hook 模块编译脚本', colors.bright);
  log('');
  log('用法: node scripts/hookers/build.js [options]', colors.cyan);
  log('');
  log('模块类型:', colors.bright);
  log('  goPlugin  编译为 hook.so（需 Linux/macOS）', colors.cyan);
  log('  grpc      编译为可执行文件', colors.cyan);
  log('  library   go build ./...（库模块）', colors.cyan);
  log('');
  log('选项:', colors.bright);
  log('  --name=<name>    只编译指定名称的模块（可多次指定）', colors.cyan);
  log('  --output=<dir>   输出目录（默认 hooks/）', colors.cyan);
  log('  --clean          编译前清理输出目录中的旧产物', colors.cyan);
  log('  --list           列出所有可用的模块', colors.cyan);
  log('  --help, -h       显示帮助信息', colors.cyan);
  log('');
  log('示例:', colors.bright);
  log('  node scripts/hookers/build.js', colors.cyan);
  log('  node scripts/hookers/build.js --name=token_usage_grpc', colors.cyan);
  log('  node scripts/hookers/build.js --list', colors.cyan);
}

// ---------- 模块发现 ----------
function discoverModules() {
  if (!fs.existsSync(hookersSrcDir)) {
    return [];
  }

  const entries = fs.readdirSync(hookersSrcDir, { withFileTypes: true });
  const modules = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    const moduleDir = path.join(hookersSrcDir, entry.name);
    const goModPath = path.join(moduleDir, 'go.mod');
    const mainGoPath = path.join(moduleDir, 'main.go');
    const hookYamlPath = path.join(moduleDir, 'hook.yaml');

    const hasGoMod = fs.existsSync(goModPath);
    const hasMainGo = fs.existsSync(mainGoPath);
    const hasHookYaml = fs.existsSync(hookYamlPath);

    if (!hasGoMod) continue;

    // 读取 hook.yaml 获取模块类型
    let hookType = 'library';
    if (hasHookYaml) {
      try {
        const yamlContent = fs.readFileSync(hookYamlPath, 'utf-8');
        const match = yamlContent.match(/hookType:\s*(\S+)/);
        if (match) {
          hookType = match[1];
        }
      } catch {
        // 忽略解析错误
      }
    }

    // 根据是否有 main.go 判断是否为可执行文件
    const moduleType = hasMainGo ? hookType : 'library';

    modules.push({
      name: entry.name,
      dir: moduleDir,
      goModPath,
      mainGoPath,
      hookYamlPath,
      hasMainGo,
      hasHookYaml,
      hookType,
      moduleType,
    });
  }

  return modules;
}

// ---------- 模块编译 ----------

/**
 * 编译 goPlugin 类型模块
 * 输出 hook.so 文件
 */
function buildGoPlugin(module, outputDir) {
  const moduleOutputDir = path.join(outputDir, module.name);
  const soPath = path.join(moduleOutputDir, 'hook.so');

  if (!fs.existsSync(moduleOutputDir)) {
    fs.mkdirSync(moduleOutputDir, { recursive: true });
  }

  step(`编译 goPlugin: ${module.name}`);

  try {
    execSync('go mod download', {
      cwd: module.dir,
      stdio: 'pipe',
      shell: true,
    });

    execSync(`go build -buildmode=plugin -o "${soPath}" .`, {
      cwd: module.dir,
      stdio: 'pipe',
      shell: true,
    });

    const stat = fs.statSync(soPath);
    const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
    ok(`编译成功: hook.so (${sizeMB} MB)`);
  } catch (err) {
    error(`编译失败: ${stripAnsi(err.message)}`);
    return false;
  }

  // 复制 hook.yaml
  if (module.hasHookYaml) {
    const destYaml = path.join(moduleOutputDir, 'hook.yaml');
    fs.copyFileSync(module.hookYamlPath, destYaml);
    ok('已复制 hook.yaml');
  }

  return true;
}

/**
 * 编译 grpc 类型模块
 * 输出可执行文件
 */
function buildGrpc(module, outputDir) {
  const moduleOutputDir = path.join(outputDir, module.name);
  const execName = process.platform === 'win32' ? `${module.name}.exe` : module.name;
  const execPath = path.join(moduleOutputDir, execName);

  if (!fs.existsSync(moduleOutputDir)) {
    fs.mkdirSync(moduleOutputDir, { recursive: true });
  }

  step(`编译 gRPC 服务: ${module.name}`);

  try {
    execSync('go mod download', {
      cwd: module.dir,
      stdio: 'pipe',
      shell: true,
    });

    execSync(`go build -o "${execPath}" .`, {
      cwd: module.dir,
      stdio: 'pipe',
      shell: true,
    });

    const stat = fs.statSync(execPath);
    const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
    ok(`编译成功: ${execName} (${sizeMB} MB)`);
  } catch (err) {
    error(`编译失败: ${stripAnsi(err.message)}`);
    return false;
  }

  // 复制 hook.yaml
  if (module.hasHookYaml) {
    const destYaml = path.join(moduleOutputDir, 'hook.yaml');
    fs.copyFileSync(module.hookYamlPath, destYaml);
    ok('已复制 hook.yaml');
  }

  return true;
}

/**
 * 编译普通库模块
 * 执行 go build ./...
 */
function buildLibrary(module) {
  step(`编译库模块: ${module.name}`);

  try {
    execSync('go mod download', {
      cwd: module.dir,
      stdio: 'pipe',
      shell: true,
    });

    execSync('go build ./...', {
      cwd: module.dir,
      stdio: 'pipe',
      shell: true,
    });

    ok('编译成功');
    return true;
  } catch (err) {
    error(`编译失败: ${stripAnsi(err.message)}`);
    return false;
  }
}

/**
 * 根据模块类型选择编译方式
 */
function buildModule(module, outputDir) {
  switch (module.moduleType) {
    case 'goPlugin':
      return buildGoPlugin(module, outputDir);
    case 'grpc':
      return buildGrpc(module, outputDir);
    case 'library':
      return buildLibrary(module);
    default:
      warn(`未知模块类型: ${module.moduleType}，尝试作为库编译`);
      return buildLibrary(module);
  }
}

// ---------- 工具函数 ----------

/**
 * 去除 ANSI 颜色代码
 */
function stripAnsi(str) {
  return str.replace(/\x1b\[[0-9;]*m/g, '');
}

// ---------- 主流程 ----------
function main() {
  section('Hook 模块编译');

  const opts = parseArgs();

  // 发现模块
  step('扫描模块目录');
  const allModules = discoverModules();

  if (allModules.length === 0) {
    warn('未发现任何模块');
    log(`模块目录: ${hookersSrcDir}`, colors.cyan);
    log('请确保模块目录包含 go.mod 文件', colors.yellow);
    process.exit(0);
  }

  ok(`发现 ${allModules.length} 个模块`);

  // 列出模式
  if (opts.list) {
    log('');
    log('可用模块:', colors.bright);
    for (const module of allModules) {
      const yamlStatus = module.hasHookYaml ? '✓' : '✗';
      const typeLabel = module.moduleType.padEnd(10);
      log(`  ${yamlStatus} [${typeLabel}] ${module.name}`, colors.cyan);
    }
    process.exit(0);
  }

  // 过滤要编译的模块
  let modulesToBuild = allModules;
  if (opts.names.length > 0) {
    modulesToBuild = allModules.filter(p => opts.names.includes(p.name));
    const notFound = opts.names.filter(n => !allModules.find(p => p.name === n));
    if (notFound.length > 0) {
      error(`未找到模块: ${notFound.join(', ')}`);
      log('使用 --list 查看可用模块', colors.yellow);
      process.exit(1);
    }
  }

  // 确定输出目录
  const outputDir = opts.output
    ? path.resolve(rootDir, opts.output)
    : path.join(rootDir, 'hooks');

  log(`输出目录: ${path.relative(rootDir, outputDir) || '.'}`, colors.cyan);
  log(`待编译: ${modulesToBuild.map(p => p.name).join(', ')}`, colors.cyan);

  // 清理模式
  if (opts.clean) {
    step('清理旧产物');
    for (const module of modulesToBuild) {
      const moduleOutputDir = path.join(outputDir, module.name);
      if (fs.existsSync(moduleOutputDir)) {
        fs.rmSync(moduleOutputDir, { recursive: true, force: true });
        ok(`已删除: ${module.name}/`);
      }
    }
  }

  // 编译模块
  let successCount = 0;
  let failCount = 0;
  const failedModules = [];

  for (const module of modulesToBuild) {
    if (buildModule(module, outputDir)) {
      successCount++;
    } else {
      failCount++;
      failedModules.push(module.name);
    }
  }

  // 汇总
  section('编译完成');
  log(`成功: ${successCount}`, colors.green);
  if (failCount > 0) {
    log(`失败: ${failCount} (已跳过)`, colors.yellow);
    log(`失败模块: ${failedModules.join(', ')}`, colors.yellow);
  }
  log(`输出: ${path.relative(rootDir, outputDir) || '.'}`, colors.cyan);
}

main();
