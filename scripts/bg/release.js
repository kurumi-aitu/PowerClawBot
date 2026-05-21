/**
 * Go 项目打包发布脚本（跨平台）
 *
 * 功能：
 *   1. 跨平台编译 Go 项目（支持 windows/linux/darwin，amd64/arm64）
 *   2. 生成压缩包（zip/tar.gz）
 *   3. 自动获取 Git 版本号
 *
 * 用法：
 *   node scripts/bg/release.js [options]
 *
 * 选项：
 *   -p, --platforms=windows  目标平台，逗号分隔（默认当前平台）
 *   -a, --arch=amd64         目标架构，逗号分隔（默认 amd64）
 *   --version=v1.0.0         指定版本号（默认从 Git 标签获取）
 *   --mode=release           构建模式：release 或 debug（默认 release）
 *   --clean                  构建前清理输出目录
 *
 * 示例：
 *   node scripts/bg/release.js
 *   node scripts/bg/release.js -p linux
 *   node scripts/bg/release.js -p windows,linux,darwin
 *   node scripts/bg/release.js -p linux -a arm64
 *   node scripts/bg/release.js --version=v1.0.0 --platforms=windows,linux,darwin
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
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

// ---------- 获取当前系统架构（映射为 Go 架构名） ----------
function getCurrentArch() {
  const arch = os.arch();
  // Node.js os.arch() -> Go GOARCH 映射
  const archMap = {
    x64: 'amd64',
    arm64: 'arm64',
    x86: '386',
    arm: 'arm',
  };
  return archMap[arch] || 'amd64';
}

// ---------- 命令行参数解析 ----------
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    version: '',
    mode: 'release',
    platforms: '',
    arch: '',
    clean: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '-p' || arg === '--platforms') {
      // -p linux 或 --platforms linux（带空格）
      opts.platforms = args[++i] || '';
    } else if (arg.startsWith('--platforms=')) {
      // --platforms=linux（等号分隔）
      opts.platforms = arg.split('=')[1];
    } else if (arg.startsWith('-p') && arg.length > 2) {
      // -plinux（无空格）
      opts.platforms = arg.substring(2);
    } else if (arg === '-a' || arg === '--arch') {
      opts.arch = args[++i] || '';
    } else if (arg.startsWith('--arch=')) {
      opts.arch = arg.split('=')[1];
    } else if (arg.startsWith('-a') && arg.length > 2) {
      opts.arch = arg.substring(2);
    } else if (arg.startsWith('--version=')) {
      opts.version = arg.split('=')[1];
    } else if (arg.startsWith('--mode=')) {
      opts.mode = arg.split('=')[1];
    } else if (arg === '--clean') {
      opts.clean = true;
    } else if (arg === '--help' || arg === '-h') {
      showHelp();
      process.exit(0);
    }
  }

  // 默认平台为当前平台
  if (!opts.platforms) {
    const platform = os.platform();
    opts.platforms = platform === 'win32' ? 'windows' : platform === 'darwin' ? 'darwin' : 'linux';
  }

  // 默认架构为当前架构
  if (!opts.arch) {
    opts.arch = getCurrentArch();
  }

  return opts;
}

function showHelp() {
  log('Go 项目打包发布脚本', colors.bright);
  log('');
  log('用法: node scripts/bg/release.js [options]', colors.cyan);
  log('');
  log('选项:', colors.bright);
  log('  -p, --platforms <平台>   目标平台，逗号分隔（默认当前平台）');
  log('  -a, --arch <架构>        目标架构，逗号分隔（默认 amd64）');
  log('  --version <版本>         指定版本号（默认从 Git 标签获取）');
  log('  --mode <模式>            构建模式：release 或 debug（默认 release）');
  log('  --clean                  构建前清理输出目录');
  log('  --help, -h               显示帮助信息');
  log('');
  log('支持的平台:', colors.bright);
  log('  windows, linux, darwin');
  log('');
  log('支持的架构:', colors.bright);
  log('  amd64, arm64');
  log('');
  log('示例:', colors.bright);
  log('  node scripts/bg/release.js');
  log('  node scripts/bg/release.js -p linux');
  log('  node scripts/bg/release.js -p windows,linux,darwin');
  log('  node scripts/bg/release.js -p linux -a arm64');
  log('  node scripts/bg/release.js --version=v1.0.0 --platforms=windows,linux,darwin');
}

// ---------- 路径常量 ----------
const rootDir = path.resolve(__dirname, '../..');
const backgroundDir = path.join(rootDir, 'background');
const publishDir = path.join(rootDir, 'publish', 'bg', 'release');
const binaryName = 'power-claw-bot';

// 平台目录名映射
const platformMap = {
  windows: 'win',
  linux: 'linux',
  darwin: 'mac',
};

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

function rmrf(target) {
  if (!fs.existsSync(target)) return;
  try {
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'ENOTEMPTY')) {
      throw new Error(
        `无法删除 ${target}（${err.code}）。\n` +
        `常见原因（Windows）：\n` +
        `  1. 文件被其他进程占用\n` +
        `  2. Windows 资源管理器或编辑器打开了该目录\n` +
        `  3. 杀毒软件正在扫描该目录\n` +
        `请关闭相关进程后重试，或手动删除该目录。`
      );
    }
    throw err;
  }
}

function mkdirp(target) {
  fs.mkdirSync(target, { recursive: true });
}

function copyFile(src, dest) {
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
    return true;
  }
  return false;
}

// ---------- 获取版本号 ----------
function getVersion() {
  step('获取版本号');

  // 首先尝试从命令行参数获取
  const opts = parseArgs();
  if (opts.version) {
    ok(`使用指定版本: ${opts.version}`);
    return opts.version;
  }

  // 尝试从 Git 标签获取
  const gitTag = execSilent('git describe --tags --abbrev=0', { cwd: rootDir });
  let version = gitTag || 'v0.0.0-dev';

  // 添加 Git commit hash
  const gitHash = execSilent('git rev-parse --short HEAD', { cwd: rootDir });
  if (gitHash) {
    version = `${version}+${gitHash}`;
  }

  ok(`版本号: ${version}`);
  return version;
}

// ---------- 编译单个平台 ----------
function buildForPlatform(osName, arch, version, mode, clean) {
  const platformDir = platformMap[osName] || osName;

  // 输出目录: publish/bg/release/<platform>/
  const outputDir = path.join(publishDir, platformDir);

  // 清理
  if (clean && fs.existsSync(outputDir)) {
    step(`清理 ${outputDir}`);
    rmrf(outputDir);
    ok('清理完成');
  }

  // 创建输出目录
  mkdirp(outputDir);

  // 文件扩展名
  const ext = osName === 'windows' ? '.exe' : '';
  const archiveExt = osName === 'windows' ? 'zip' : 'tar.gz';
  const binaryPath = path.join(outputDir, `${binaryName}${ext}`);

  log(`\n  编译 ${osName}/${arch} -> publish/bg/release/${platformDir}/`, colors.green);

  // 设置环境变量
  const env = Object.assign({}, process.env, {
    GOOS: osName,
    GOARCH: arch,
    CGO_ENABLED: '0',
  });

  // 编译参数
  let ldflags = `-s -w -X main.Version=${version}`;
  if (mode === 'debug') {
    ldflags = `-X main.Version=${version}`;
  }

  // 编译
  const buildCmd = `go build -ldflags "${ldflags}" -o "${binaryPath}" ./gateway/`;
  if (!exec(buildCmd, { cwd: backgroundDir, env })) {
    error(`编译失败: ${osName}/${arch}`);
    return null;
  }

  ok(`二进制文件: ${binaryPath}`);

  // 复制必要文件
  step('复制资源文件');
  const readmeSrc = path.join(rootDir, 'README.md');
  if (copyFile(readmeSrc, path.join(outputDir, 'README.md'))) {
    ok('README.md 已复制');
  }

  // 打包
  step('打包');
  const archiveName = `${binaryName}-${version}-${platformDir}-${arch}.${archiveExt}`;
  const archivePath = path.join(outputDir, archiveName);

  if (archiveExt === 'zip') {
    // Windows zip 打包
    const zipCmd = `powershell -Command "Compress-Archive -Path '${outputDir}\\*' -DestinationPath '${archivePath}' -Force"`;
    if (!exec(zipCmd, { cwd: outputDir })) {
      error('zip 打包失败');
      return null;
    }
  } else {
    // Linux/macOS tar.gz 打包
    const tarCmd = `tar -czf "${archivePath}" -C "${outputDir}" .`;
    if (!exec(tarCmd, { cwd: outputDir })) {
      error('tar.gz 打包失败');
      return null;
    }
  }

  ok(`压缩包: ${archivePath}`);
  return archivePath;
}

// ---------- 列出生成的文件 ----------
function listArtifacts() {
  step('生成的文件');

  if (!fs.existsSync(publishDir)) {
    warn('输出目录不存在');
    return;
  }

  const artifacts = [];
  const platformDirs = fs.readdirSync(publishDir);

  for (const platformDir of platformDirs) {
    const platformPath = path.join(publishDir, platformDir);
    if (!fs.statSync(platformPath).isDirectory()) continue;

    const files = fs.readdirSync(platformPath);
    for (const file of files) {
      const filePath = path.join(platformPath, file);
      const stat = fs.statSync(filePath);
      if (stat.isFile() && (file.endsWith('.zip') || file.endsWith('.tar.gz'))) {
        const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
        artifacts.push({ file: `${platformDir}/${file}`, size: sizeMB });
      }
    }
  }

  if (artifacts.length === 0) {
    warn('未找到生成的文件');
  } else {
    log('\n产物列表:', colors.cyan);
    for (const artifact of artifacts) {
      log(`  - ${artifact.file}  (${artifact.size} MB)`, colors.green);
    }
  }
}

// ---------- 主流程 ----------
section('Go 项目打包发布');

const opts = parseArgs();

log(`项目根目录: ${rootDir}`);
log(`Background 目录: ${backgroundDir}`);
log(`输出目录: ${publishDir}`);
log(`参数: ${JSON.stringify(opts, null, 2)}`);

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
  // 获取版本号
  const version = getVersion();

  // 解析平台和架构列表
  const platformList = opts.platforms.split(',').map(p => p.trim());
  const archList = opts.arch.split(',').map(a => a.trim());

  // 编译所有平台和架构组合
  const artifacts = [];
  for (const platform of platformList) {
    for (const arch of archList) {
      const artifact = buildForPlatform(platform, arch, version, opts.mode, opts.clean);
      if (artifact) {
        artifacts.push(artifact);
      }
    }
  }

  // 列出生成的文件
  listArtifacts();

  // 完成
  section('发布完成');
  log(`\n输出目录: ${publishDir}`, colors.bright);
  log(`共生成 ${artifacts.length} 个文件`, colors.cyan);

} catch (err) {
  error('\n发布失败');
  console.error(err);
  process.exit(1);
}
