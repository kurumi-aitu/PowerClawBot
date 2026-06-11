/**
 * Hook 插件编译脚本
 *
 * 功能：
 *   1. 扫描 hookers/ 目录下的所有插件子目录
 *   2. 编译 goPlugin 类型的插件为 hook.so
 *   3. 将 hook.so 和 hook.yaml 复制到输出目录
 *
 * 用法：
 *   node scripts/hookers/build.js [options]
 *
 * 选项：
 *   --name=<name>    只编译指定名称的插件（可多次指定）
 *   --output=<dir>   输出目录（默认 hooks/）
 *   --clean          编译前清理输出目录中的旧产物
 *   --list           列出所有可用的插件
 *   --help, -h       显示帮助信息
 *
 * 示例：
 *   node scripts/hookers/build.js                   # 编译所有插件
 *   node scripts/hookers/build.js --name=token_usage # 编译指定插件
 *   node scripts/hookers/build.js --list             # 列出所有插件
 *
 * 注意：
 *   Go plugin 仅支持 Linux/macOS，不支持 Windows。
 *   Windows 用户请在 WSL 或 Linux 环境下执行此脚本。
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
  log('Hook 插件编译脚本', colors.bright);
  log('');
  log('用法: node scripts/hookers/build.js [options]', colors.cyan);
  log('');
  log('选项:', colors.bright);
  log('  --name=<name>    只编译指定名称的插件（可多次指定）', colors.cyan);
  log('  --output=<dir>   输出目录（默认 hooks/）', colors.cyan);
  log('  --clean          编译前清理输出目录中的旧产物', colors.cyan);
  log('  --list           列出所有可用的插件', colors.cyan);
  log('  --help, -h       显示帮助信息', colors.cyan);
  log('');
  log('注意:', colors.bright);
  log('  Go plugin 仅支持 Linux/macOS，不支持 Windows', colors.yellow);
  log('  Windows 用户请在 WSL 或 Linux 环境下执行', colors.yellow);
  log('');
  log('示例:', colors.bright);
  log('  node scripts/hookers/build.js', colors.cyan);
  log('  node scripts/hookers/build.js --name=token_usage', colors.cyan);
  log('  node scripts/hookers/build.js --list', colors.cyan);
}

// ---------- 插件发现 ----------
function discoverPlugins() {
  if (!fs.existsSync(hookersSrcDir)) {
    return [];
  }

  const entries = fs.readdirSync(hookersSrcDir, { withFileTypes: true });
  const plugins = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    const pluginDir = path.join(hookersSrcDir, entry.name);
    const goModPath = path.join(pluginDir, 'go.mod');
    const mainGoPath = path.join(pluginDir, 'main.go');
    const hookYamlPath = path.join(pluginDir, 'hook.yaml');

    const hasGoMod = fs.existsSync(goModPath);
    const hasMainGo = fs.existsSync(mainGoPath);
    const hasHookYaml = fs.existsSync(hookYamlPath);

    if (hasGoMod && hasMainGo) {
      let hookType = 'unknown';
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

      plugins.push({
        name: entry.name,
        dir: pluginDir,
        goModPath,
        mainGoPath,
        hookYamlPath,
        hasHookYaml,
        hookType,
      });
    }
  }

  return plugins;
}

// ---------- 插件编译 ----------
function buildPlugin(plugin, outputDir) {
  const pluginOutputDir = path.join(outputDir, plugin.name);
  const soPath = path.join(pluginOutputDir, 'hook.so');

  if (!fs.existsSync(pluginOutputDir)) {
    fs.mkdirSync(pluginOutputDir, { recursive: true });
  }

  step(`编译插件: ${plugin.name}`);

  try {
    execSync('go mod download', {
      cwd: plugin.dir,
      stdio: 'pipe',
      shell: true,
    });

    execSync(`go build -buildmode=plugin -o "${soPath}" .`, {
      cwd: plugin.dir,
      stdio: 'pipe',
      shell: true,
    });

    const stat = fs.statSync(soPath);
    const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
    ok(`编译成功: hook.so (${sizeMB} MB)`);
  } catch (err) {
    error(`编译失败: ${err.message}`);
    if (err.stderr) {
      log(err.stderr.toString(), colors.red);
    }
    return false;
  }

  if (plugin.hasHookYaml) {
    const destYaml = path.join(pluginOutputDir, 'hook.yaml');
    fs.copyFileSync(plugin.hookYamlPath, destYaml);
    ok('已复制 hook.yaml');
  } else {
    warn('hook.yaml 不存在，跳过复制');
  }

  return true;
}

// ---------- 主流程 ----------
function main() {
  section('Hook 插件编译');

  const opts = parseArgs();

  // 发现插件
  step('扫描插件目录');
  const allPlugins = discoverPlugins();

  if (allPlugins.length === 0) {
    warn('未发现任何插件');
    log(`插件目录: ${hookersSrcDir}`, colors.cyan);
    log('请确保插件目录包含 go.mod 和 main.go 文件', colors.yellow);
    process.exit(0);
  }

  ok(`发现 ${allPlugins.length} 个插件`);

  // 列出模式
  if (opts.list) {
    log('');
    log('可用插件:', colors.bright);
    for (const plugin of allPlugins) {
      const yamlStatus = plugin.hasHookYaml ? '✓' : '✗';
      log(`  ${yamlStatus} ${plugin.name} (${plugin.hookType})`, colors.cyan);
    }
    process.exit(0);
  }

  // 过滤要编译的插件
  let pluginsToBuild = allPlugins;
  if (opts.names.length > 0) {
    pluginsToBuild = allPlugins.filter(p => opts.names.includes(p.name));
    const notFound = opts.names.filter(n => !allPlugins.find(p => p.name === n));
    if (notFound.length > 0) {
      error(`未找到插件: ${notFound.join(', ')}`);
      log('使用 --list 查看可用插件', colors.yellow);
      process.exit(1);
    }
  }

  // 确定输出目录
  const outputDir = opts.output
    ? path.resolve(rootDir, opts.output)
    : path.join(rootDir, 'hooks');

  log(`输出目录: ${path.relative(rootDir, outputDir) || '.'}`, colors.cyan);
  log(`待编译: ${pluginsToBuild.map(p => p.name).join(', ')}`, colors.cyan);

  // 清理模式
  if (opts.clean) {
    step('清理旧产物');
    for (const plugin of pluginsToBuild) {
      const soPath = path.join(outputDir, plugin.name, 'hook.so');
      if (fs.existsSync(soPath)) {
        fs.unlinkSync(soPath);
        ok(`已删除: ${plugin.name}/hook.so`);
      }
    }
  }

  // 编译插件
  let successCount = 0;
  let failCount = 0;

  for (const plugin of pluginsToBuild) {
    if (plugin.hookType !== 'goPlugin' && plugin.hookType !== 'unknown') {
      warn(`跳过 ${plugin.name}: 类型为 ${plugin.hookType}，非 goPlugin`);
      continue;
    }

    if (buildPlugin(plugin, outputDir)) {
      successCount++;
    } else {
      failCount++;
    }
  }

  // 汇总
  section('编译完成');
  log(`成功: ${successCount}`, colors.green);
  if (failCount > 0) {
    log(`失败: ${failCount}`, colors.red);
  }
  log(`输出: ${path.relative(rootDir, outputDir) || '.'}`, colors.cyan);
}

main();
