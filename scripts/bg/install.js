/**
 * Go workspace 依赖管理脚本（跨平台）
 *
 * 功能：
 *   1. 同步 Go workspace 依赖
 *   2. 整理各模块的 go.mod
 *   3. 更新依赖到最新版本
 *   4. 构建所有模块
 *   5. 运行测试
 *
 * 用法：
 *   node scripts/bg/install.js [install|tidy|update|build|test]
 *
 * 命令说明：
 *   install  - 同步 workspace + 整理所有模块依赖（默认）
 *   tidy     - 仅整理所有模块的 go.mod
 *   update   - 更新所有依赖到最新版本
 *   build    - 构建所有模块
 *   test     - 运行所有模块的测试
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
const backgroundDir = path.join(rootDir, 'background');

// Go 模块列表
const modules = [
  'common',
  'env',
  'impls',
  'logger',
  'memory',
  'node-manager',
  'python-manager',
  'mcps',
  'rag',
  'embed',
  'prompt',
  'repositories',
  'agents',
  'ai',
  'execute',
  'tasks',
  'hookers',
  'gateway',
  'coding_agent_gateway',
];

// ---------- shell 工具 ----------
function exec(cmd, options = {}) {
  log(`  $ ${cmd}`, colors.yellow);
  try {
    execSync(cmd, { stdio: 'inherit', shell: true, ...options });
    return true;
  } catch (err) {
    error(`命令执行失败: ${cmd}`);
    return false;
  }
}

// ---------- 命令处理函数 ----------
function installCommand() {
  step('同步 Go workspace');
  if (!exec('go work sync', { cwd: backgroundDir })) {
    process.exit(1);
  }
  ok('workspace 同步完成');

  step('整理所有模块依赖');
  for (const mod of modules) {
    const modDir = path.join(backgroundDir, mod);
    const goModPath = path.join(modDir, 'go.mod');

    if (!fs.existsSync(goModPath)) {
      warn(`跳过 ${mod}（未找到 go.mod）`);
      continue;
    }

    log(`\n  整理 ${mod}...`, colors.cyan);
    if (!exec('go mod tidy', { cwd: modDir })) {
      error(`${mod} 整理失败`);
      continue;
    }
    ok(`${mod} 整理完成`);
  }

  log('\n  ✓ 所有模块依赖整理完成', colors.green);
}

function tidyCommand() {
  step('整理所有模块依赖');
  for (const mod of modules) {
    const modDir = path.join(backgroundDir, mod);
    const goModPath = path.join(modDir, 'go.mod');

    if (!fs.existsSync(goModPath)) {
      warn(`跳过 ${mod}（未找到 go.mod）`);
      continue;
    }

    log(`\n  整理 ${mod}...`, colors.cyan);
    if (!exec('go mod tidy', { cwd: modDir })) {
      error(`${mod} 整理失败`);
      continue;
    }
    ok(`${mod} 整理完成`);
  }

  log('\n  ✓ 所有模块依赖整理完成', colors.green);
}

function updateCommand() {
  step('更新所有依赖到最新版本');
  for (const mod of modules) {
    const modDir = path.join(backgroundDir, mod);
    const goModPath = path.join(modDir, 'go.mod');

    if (!fs.existsSync(goModPath)) {
      warn(`跳过 ${mod}（未找到 go.mod）`);
      continue;
    }

    log(`\n  更新 ${mod}...`, colors.cyan);
    if (!exec('go get -u ./... && go mod tidy', { cwd: modDir })) {
      error(`${mod} 更新失败`);
      continue;
    }
    ok(`${mod} 更新完成`);
  }

  step('同步 Go workspace');
  if (!exec('go work sync', { cwd: backgroundDir })) {
    process.exit(1);
  }
  ok('workspace 同步完成');

  log('\n  ✓ 所有依赖更新完成', colors.green);
}

function buildCommand() {
  step('构建所有模块');
  let failed = 0;

  for (const mod of modules) {
    log(`\n  构建 ${mod}...`, colors.cyan);
    if (!exec(`go build "./${mod}/..."`, { cwd: backgroundDir })) {
      error(`${mod} 构建失败`);
      failed++;
    } else {
      ok(`${mod} 构建完成`);
    }
  }

  if (failed > 0) {
    error(`\n  ${failed} 个模块构建失败`);
    process.exit(1);
  }

  log('\n  ✓ 所有模块构建完成', colors.green);
}

function testCommand() {
  step('运行所有模块测试');
  let failed = 0;

  for (const mod of modules) {
    log(`\n  测试 ${mod}...`, colors.cyan);
    if (!exec(`go test "./${mod}/..."`, { cwd: backgroundDir })) {
      error(`${mod} 测试失败`);
      failed++;
    } else {
      ok(`${mod} 测试完成`);
    }
  }

  if (failed > 0) {
    error(`\n  ${failed} 个模块测试失败`);
    process.exit(1);
  }

  log('\n  ✓ 所有模块测试完成', colors.green);
}

function showHelp() {
  log('Go workspace 依赖管理脚本', colors.bright);
  log('');
  log('用法: node scripts/bg/install.js [install|tidy|update|build|test]', colors.cyan);
  log('');
  log('命令说明:', colors.bright);
  log('  install  - 同步 workspace + 整理所有模块依赖（默认）');
  log('  tidy     - 仅整理所有模块的 go.mod');
  log('  update   - 更新所有依赖到最新版本');
  log('  build    - 构建所有模块');
  log('  test     - 运行所有模块的测试');
  log('');
  log('示例:', colors.bright);
  log('  node scripts/bg/install.js           # 执行 install 命令');
  log('  node scripts/bg/install.js build      # 构建所有模块');
  log('  node scripts/bg/install.js test       # 运行测试');
}

// ---------- 主流程 ----------
const command = process.argv[2] || 'install';

log('========================================', colors.bright);
log(' Go Workspace 依赖管理', colors.bright + colors.cyan);
log('========================================', colors.bright);
log(`项目根目录: ${rootDir}`);
log(`Background 目录: ${backgroundDir}`);
log(`命令: ${command}`);

// 检查 background 目录是否存在
if (!fs.existsSync(backgroundDir)) {
  error(`background 目录不存在: ${backgroundDir}`);
  process.exit(1);
}

// 检查 go.work 文件是否存在
const goWorkPath = path.join(backgroundDir, 'go.work');
if (!fs.existsSync(goWorkPath)) {
  error(`go.work 文件不存在: ${goWorkPath}`);
  process.exit(1);
}

try {
  switch (command.toLowerCase()) {
    case 'install':
      installCommand();
      break;
    case 'tidy':
      tidyCommand();
      break;
    case 'update':
      updateCommand();
      break;
    case 'build':
      buildCommand();
      break;
    case 'test':
      testCommand();
      break;
    case 'help':
    case '--help':
    case '-h':
      showHelp();
      break;
    default:
      error(`未知命令: ${command}`);
      showHelp();
      process.exit(1);
  }
} catch (err) {
  error('执行失败');
  console.error(err);
  process.exit(1);
}
