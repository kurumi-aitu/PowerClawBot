/**
 * Wasm 插件编译脚本
 *
 * 功能：
 *   1. 编译 Go 代码为 WebAssembly (WASI)
 *   2. 支持编译单个或所有插件
 *   3. 自动检测 Go 环境
 *
 * 用法：
 *   node scripts/plugin/build.js [pluginName] [options]
 *
 * 参数：
 *   pluginName   插件名称（目录名），不指定则编译所有插件
 *
 * 选项：
 *   --clean      编译前清理旧的 .wasm 文件
 *   --verbose    显示详细编译信息
 *   --help, -h   显示帮助信息
 *
 * 示例：
 *   node scripts/plugin/build.js                  # 编译所有插件
 *   node scripts/plugin/build.js tenant_login     # 编译指定插件
 *   node scripts/plugin/build.js --clean          # 清理后编译所有插件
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
  gray: '\x1b[90m',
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
const rootDir = path.resolve(__dirname, '../..');
const pluginsDir = path.join(rootDir, 'plugins');

// ---------- 命令行参数解析 ----------
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    pluginName: '',
    clean: false,
    verbose: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--clean') {
      opts.clean = true;
    } else if (arg === '--verbose') {
      opts.verbose = true;
    } else if (arg === '--help' || arg === '-h') {
      showHelp();
      process.exit(0);
    } else if (!arg.startsWith('-')) {
      opts.pluginName = arg;
    }
  }

  return opts;
}

function showHelp() {
  log('Wasm 插件编译脚本', colors.bright);
  log('');
  log('用法: node scripts/plugin/build.js [pluginName] [options]', colors.cyan);
  log('');
  log('参数:', colors.bright);
  log('  pluginName    插件名称（目录名），不指定则编译所有插件');
  log('');
  log('选项:', colors.bright);
  log('  --clean       编译前清理旧的 .wasm 文件');
  log('  --verbose     显示详细编译信息');
  log('  --help, -h    显示帮助信息');
  log('');
  log('示例:', colors.bright);
  log('  node scripts/plugin/build.js                  # 编译所有插件');
  log('  node scripts/plugin/build.js tenant_login     # 编译指定插件');
  log('  node scripts/plugin/build.js --clean          # 清理后编译所有插件');
}

// ---------- 工具函数 ----------
function exec(cmd, options = {}) {
  log(`  $ ${cmd}`, colors.yellow);
  try {
    execSync(cmd, { stdio: 'inherit', shell: true, ...options });
    return true;
  } catch (err) {
    error(`命令执行失败: ${cmd}`);
    if (err.stderr) {
      error(err.stderr.toString());
    }
    return false;
  }
}

function execSilent(cmd, options = {}) {
  try {
    return execSync(cmd, { encoding: 'utf-8', shell: true, ...options }).trim();
  } catch (err) {
    return null;
  }
}

// ---------- 检查 Go 环境 ----------
function checkGoEnvironment() {
  step('检查 Go 环境');

  const goVersion = execSilent('go version');
  if (!goVersion) {
    error('未检测到 Go 环境，请先安装 Go 1.21+');
    process.exit(1);
  }

  ok(`Go 版本: ${goVersion}`);

  // 检查 Go 版本是否支持 WASI
  const versionMatch = goVersion.match(/go(\d+)\.(\d+)/);
  if (versionMatch) {
    const major = parseInt(versionMatch[1]);
    const minor = parseInt(versionMatch[2]);
    if (major < 1 || (major === 1 && minor < 21)) {
      error('Go 版本过低，编译 WASM 需要 Go 1.21+');
      process.exit(1);
    }
    ok('Go 版本支持 WASI 编译');
  }
}

// ---------- 获取插件列表 ----------
function getPluginList() {
  if (!fs.existsSync(pluginsDir)) {
    return [];
  }

  return fs.readdirSync(pluginsDir).filter(name => {
    const pluginDir = path.join(pluginsDir, name);
    const goModPath = path.join(pluginDir, 'go.mod');
    return fs.statSync(pluginDir).isDirectory() && fs.existsSync(goModPath);
  });
}

// ---------- 编译单个插件 ----------
function buildPlugin(pluginName, clean, verbose) {
  const pluginDir = path.join(pluginsDir, pluginName);
  const goModPath = path.join(pluginDir, 'go.mod');
  const wasmOutput = path.join(pluginDir, 'plugin.wasm');

  // 检查插件目录是否存在
  if (!fs.existsSync(pluginDir)) {
    error(`插件目录不存在: ${pluginDir}`);
    return false;
  }

  // 检查 go.mod 是否存在
  if (!fs.existsSync(goModPath)) {
    error(`go.mod 不存在: ${goModPath}`);
    return false;
  }

  // 清理旧文件
  if (clean && fs.existsSync(wasmOutput)) {
    step(`清理旧文件: plugin.wasm`);
    fs.unlinkSync(wasmOutput);
    ok('清理完成');
  }

  // 编译
  step(`编译插件: ${pluginName}`);

  const env = Object.assign({}, process.env, {
    GOOS: 'wasip1',
    GOARCH: 'wasm',
    CGO_ENABLED: '0',
  });

  const buildCmd = `go build -o plugin.wasm .`;
  if (!exec(buildCmd, { cwd: pluginDir, env })) {
    error(`编译失败: ${pluginName}`);
    return false;
  }

  // 检查输出文件
  if (fs.existsSync(wasmOutput)) {
    const stat = fs.statSync(wasmOutput);
    const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
    ok(`编译成功: plugin.wasm (${sizeMB} MB)`);
    return true;
  } else {
    error('编译完成但未找到输出文件');
    return false;
  }
}

// ---------- 主流程 ----------
section('Wasm 插件编译');

const opts = parseArgs();

log(`项目根目录: ${rootDir}`);
log(`插件目录: ${pluginsDir}`);
if (opts.pluginName) {
  log(`目标插件: ${opts.pluginName}`);
}
log(`选项: clean=${opts.clean}, verbose=${opts.verbose}`);

// 检查 Go 环境
checkGoEnvironment();

// 检查插件目录是否存在
if (!fs.existsSync(pluginsDir)) {
  error(`插件目录不存在: ${pluginsDir}`);
  process.exit(1);
}

// 获取要编译的插件列表
let plugins = [];
if (opts.pluginName) {
  // 编译指定插件
  plugins = [opts.pluginName];
} else {
  // 编译所有插件
  plugins = getPluginList();
}

if (plugins.length === 0) {
  warn('未找到任何插件');
  process.exit(0);
}

log(`\n待编译插件: ${plugins.join(', ')}`, colors.cyan);

// 编译所有插件
let successCount = 0;
let failCount = 0;

for (const plugin of plugins) {
  log(`\n${'─'.repeat(40)}`, colors.gray);
  const success = buildPlugin(plugin, opts.clean, opts.verbose);
  if (success) {
    successCount++;
  } else {
    failCount++;
  }
}

// 输出结果
section('编译完成');

log(`\n成功: ${successCount}`, colors.green);
if (failCount > 0) {
  log(`失败: ${failCount}`, colors.red);
}

// 列出生成的文件
step('生成的文件');
for (const plugin of plugins) {
  const wasmPath = path.join(pluginsDir, plugin, 'plugin.wasm');
  if (fs.existsSync(wasmPath)) {
    const stat = fs.statSync(wasmPath);
    const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
    log(`  - plugins/${plugin}/plugin.wasm  (${sizeMB} MB)`, colors.green);
  }
}

if (failCount > 0) {
  process.exit(1);
}
