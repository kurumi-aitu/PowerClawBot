/**
 * 桌面端发布脚本（前端版本）
 *
 * 功能：
 *   1. 构建并发布桌面版本（Electron）
 *   2. 把 gateway 服务连同所有 workspace 依赖一起打包进 Electron 资源中
 *   3. 仅打包编译产物（dist），不包含任何 src 源码
 *   4. 通过 electron-builder 同时产出 NSIS 安装版与 portable 免安装版
 *
 * 用法：
 *   node scripts/ft/publish_desktop.js
 *   node scripts/ft/publish_desktop.js --target=installer  # 仅打 NSIS 安装版
 *   node scripts/ft/publish_desktop.js --target=portable   # 仅打 Portable 免安装版
 *   node scripts/ft/publish_desktop.js --skip-build        # 跳过 workspace 构建
 *   node scripts/ft/publish_desktop.js --skip-install      # 跳过 gateway 生产依赖安装
 *   node scripts/ft/publish_desktop.js --only-stage        # 只做 staging，不调用 electron-builder
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync, spawnSync } = require('child_process');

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

// ---------- 命令行参数 ----------
const args = process.argv.slice(2);

// --target=installer|portable|all（默认 all，等价于不传）
function parseTarget(argv) {
  const arg = argv.find((a) => a.startsWith('--target='));
  if (!arg) return 'all';
  const v = arg.split('=')[1];
  if (v === 'installer' || v === 'portable' || v === 'all') return v;
  warn(`未知 --target 值 "${v}"，回退为 all`);
  return 'all';
}

const opts = {
  skipBuild: args.includes('--skip-build'),
  skipInstall: args.includes('--skip-install'),
  onlyStage: args.includes('--only-stage'),
  target: parseTarget(args), // 'all' | 'installer' | 'portable'
};

// ---------- 路径常量 ----------
const rootDir = path.resolve(__dirname, '../..');
const frontDir = path.join(rootDir, 'front');
const desktopDir = path.join(frontDir, 'packages', 'desktop');
const backgroundDir = path.join(rootDir, 'background');
// gateway 资源 staging（会被 electron-builder 通过 extraResources 拷贝到安装包）
const gatewayStagingDir = path.join(desktopDir, 'release-gateway');
// electron-builder 的产物目录 - 输出到 publish/ft/release/<platform>
const releaseOutDir = path.join(rootDir, 'publish', 'ft', 'release');
// electron-builder 配置文件（脚本运行时生成，运行结束后删除）
const builderConfigPath = path.join(desktopDir, 'electron-builder.generated.json');

// 平台目录名映射
const platformMap = {
  win32: 'win',
  linux: 'linux',
  darwin: 'mac',
};

// gateway 需要的所有 workspace 本地依赖（Go 模块）
const goModules = [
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
  'ai',
  'execute',
  'tasks',
  'gateway',
];

// ---------- shell 工具 ----------
function exec(cmd, options = {}) {
  log(`  $ ${cmd}`, colors.yellow);
  execSync(cmd, { stdio: 'inherit', shell: true, ...options });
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

// 复制目录（带过滤器）
function copyDir(src, dest, filter = null) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    mkdirp(dest);
    for (const entry of fs.readdirSync(src)) {
      copyDir(path.join(src, entry), path.join(dest, entry), filter);
    }
  } else {
    if (filter && !filter(src)) return;
    fs.copyFileSync(src, dest);
  }
}

// 仅保留 dist 中的运行代码：排除 .d.ts / .map / tsbuildinfo
function isShippableDistFile(filePath) {
  if (filePath.endsWith('.d.ts')) return false;
  if (filePath.endsWith('.d.ts.map')) return false;
  if (filePath.endsWith('.tsbuildinfo')) return false;
  return true;
}

// 在 .pnpm 目录中查找 7zip-bin 提供的 7za.exe
function find7za() {
  if (process.platform !== 'win32') return null;
  const pnpmDir = path.join(rootDir, 'node_modules', '.pnpm');
  if (!fs.existsSync(pnpmDir)) return null;
  for (const entry of fs.readdirSync(pnpmDir)) {
    if (entry.startsWith('7zip-bin@')) {
      const p = path.join(pnpmDir, entry, 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe');
      if (fs.existsSync(p)) return p;
    }
  }
  return null;
}

/**
 * 预先准备 electron-builder 的 winCodeSign 缓存
 */
function prepareWinCodeSignCache() {
  if (process.platform !== 'win32') return;

  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const cacheRoot = path.join(localAppData, 'electron-builder', 'Cache', 'winCodeSign');
  const cacheDir = path.join(cacheRoot, 'winCodeSign-2.6.0');
  const sentinel = path.join(cacheDir, 'rcedit-x64.exe');

  if (fs.existsSync(sentinel)) {
    ok('winCodeSign 缓存已就绪，跳过预解压');
    return;
  }

  step('预下载并解压 winCodeSign（绕过 darwin 符号链接权限问题）');

  const seven = find7za();
  if (!seven) {
    throw new Error('未找到 7za.exe（7zip-bin），请先 pnpm install');
  }

  mkdirp(cacheRoot);
  const tmpFile = path.join(cacheRoot, `winCodeSign-2.6.0-${Date.now()}.7z`);
  const downloadUrl = 'https://npmmirror.com/mirrors/electron-builder-binaries/winCodeSign-2.6.0/winCodeSign-2.6.0.7z';

  try {
    exec(`curl -fSL -o "${tmpFile}" "${downloadUrl}"`);
    rmrf(cacheDir);
    mkdirp(cacheDir);
    exec(`"${seven}" x "${tmpFile}" -o"${cacheDir}" -xr!libcrypto.dylib -xr!libssl.dylib -y -bsp1`);

    if (!fs.existsSync(sentinel)) {
      throw new Error(`解压完成但未找到 ${sentinel}，缓存预热失败`);
    }
    ok('winCodeSign 缓存已生成');
  } finally {
    try { fs.unlinkSync(tmpFile); } catch (_) {}
  }
}

// ---------- 主流程 ----------
section('Power Claw Bot 桌面端发布脚本（前端版本）');

const currentPlatform = platformMap[os.platform()] || os.platform();
const platformReleaseDir = path.join(releaseOutDir, currentPlatform);

log(`项目根目录: ${rootDir}`);
log(`前端目录: ${frontDir}`);
log(`桌面端目录: ${desktopDir}`);
log(`Background 目录: ${backgroundDir}`);
log(`Gateway Staging: ${gatewayStagingDir}`);
log(`输出目录: ${platformReleaseDir}`);
log(`参数: ${JSON.stringify(opts)}`);

try {
  // -------------------------------------------------------------
  // 1. 构建 Go 后端（background 目录下的 gateway）
  // -------------------------------------------------------------
  if (!opts.skipBuild) {
    step('构建 Go 后端（background/gateway）');
    exec('go build -o gateway.exe ./gateway/', { cwd: backgroundDir });
    ok('Go 后端构建完成');
  } else {
    warn('已跳过 Go 后端构建（--skip-build）');
  }

  // -------------------------------------------------------------
  // 2. 构建前端 workspace 包
  // -------------------------------------------------------------
  if (!opts.skipBuild) {
    step('构建前端 workspace 包（pnpm -r build）');
    exec('pnpm -r --workspace-concurrency=1 --no-bail run build', { cwd: rootDir });
    ok('前端 workspace 构建完成');
  } else {
    warn('已跳过前端 workspace 构建（--skip-build）');
  }

  // -------------------------------------------------------------
  // 3. 清理旧的 staging / 输出目录
  // -------------------------------------------------------------
  step('清理旧的 staging / 输出 / 配置');
  rmrf(gatewayStagingDir);
  // 清理当前平台的输出目录
  rmrf(platformReleaseDir);
  rmrf(builderConfigPath);
  ok('清理完成');

  // -------------------------------------------------------------
  // 4. 把 gateway + 所有 Go 模块 staging 到 release-gateway
  // -------------------------------------------------------------
  step('Staging Gateway 服务（Go 后端）');

  mkdirp(gatewayStagingDir);

  // 4.1 复制 gateway 可执行文件
  const gatewayExeSrc = path.join(backgroundDir, 'gateway.exe');
  const gatewayExeDest = path.join(gatewayStagingDir, 'gateway.exe');
  if (fs.existsSync(gatewayExeSrc)) {
    fs.copyFileSync(gatewayExeSrc, gatewayExeDest);
    ok('gateway.exe 已复制');
  } else {
    warn('gateway.exe 不存在，跳过');
  }

  // 4.2 复制 Go 模块配置文件
  for (const mod of goModules) {
    const modSrcDir = path.join(backgroundDir, mod);
    if (!fs.existsSync(modSrcDir)) {
      warn(`跳过不存在的模块: ${mod}`);
      continue;
    }

    const modDestDir = path.join(gatewayStagingDir, mod);
    mkdirp(modDestDir);

    // 复制 go.mod 和 go.sum
    const goModSrc = path.join(modSrcDir, 'go.mod');
    const goSumSrc = path.join(modSrcDir, 'go.sum');
    if (fs.existsSync(goModSrc)) {
      fs.copyFileSync(goModSrc, path.join(modDestDir, 'go.mod'));
    }
    if (fs.existsSync(goSumSrc)) {
      fs.copyFileSync(goSumSrc, path.join(modDestDir, 'go.sum'));
    }

    ok(`${mod} 已 staging`);
  }

  // 4.3 复制 go.work 文件
  const goWorkSrc = path.join(backgroundDir, 'go.work');
  const goWorkSumSrc = path.join(backgroundDir, 'go.work.sum');
  if (fs.existsSync(goWorkSrc)) {
    fs.copyFileSync(goWorkSrc, path.join(gatewayStagingDir, 'go.work'));
  }
  if (fs.existsSync(goWorkSumSrc)) {
    fs.copyFileSync(goWorkSumSrc, path.join(gatewayStagingDir, 'go.work.sum'));
  }

  // 4.4 复制配置文件
  const configSrc = path.join(backgroundDir, 'config.yaml');
  if (fs.existsSync(configSrc)) {
    fs.copyFileSync(configSrc, path.join(gatewayStagingDir, 'config.yaml'));
    ok('配置文件已复制');
  }

  ok('Gateway staging 完成');

  // -------------------------------------------------------------
  // 5. 构建桌面端（前端 + Electron 主进程）
  // -------------------------------------------------------------
  if (!opts.skipBuild) {
    step('构建桌面端（vite build + vite-plugin-electron）');
    exec('pnpm run build', { cwd: desktopDir });
    ok('桌面端构建完成');
  }

  // 校验桌面构建产物
  const desktopDistDir = path.join(desktopDir, 'dist');
  const desktopElectronDir = path.join(desktopDir, 'dist-electron');
  if (!fs.existsSync(path.join(desktopElectronDir, 'main.cjs'))) {
    throw new Error(`未找到 dist-electron/main.cjs，请检查桌面端构建`);
  }
  if (!fs.existsSync(path.join(desktopDistDir, 'index.html'))) {
    throw new Error(`未找到 dist/index.html，请检查桌面端构建`);
  }

  // -------------------------------------------------------------
  // 6. 生成生产环境 Electron 入口
  // -------------------------------------------------------------
  step('生成生产环境 Electron 入口 dist-electron/main-prod.cjs');

  const prodEntryContent = `/**
 * 生产环境 Electron 入口（由 publish_desktop.js 自动生成）
 *
 * 启动流程：
 *   1. 启动位于 process.resourcesPath/gateway 中的 gateway 服务
 *   2. 加载原始 main.cjs，由其负责创建 BrowserWindow
 *   3. app 退出时同步关闭 gateway 子进程
 */
'use strict';

const path = require('path');
const { app } = require('electron');
const { spawn } = require('child_process');

let gatewayChild = null;

function resolveGatewayPaths() {
  if (!app.isPackaged) return null;
  const base = path.join(process.resourcesPath, 'gateway');
  return {
    cwd: base,
    exe: path.join(base, 'gateway.exe'),
  };
}

function startGateway() {
  const cfg = resolveGatewayPaths();
  if (!cfg) {
    console.log('[gateway] 非 packaged 环境，跳过内置 gateway 启动');
    return;
  }

  if (!require('fs').existsSync(cfg.exe)) {
    console.error('[gateway] 可执行文件不存在:', cfg.exe);
    return;
  }

  console.log('[gateway] 启动:', cfg.exe);

  gatewayChild = spawn(cfg.exe, [], {
    cwd: cfg.cwd,
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: false,
  });

  if (gatewayChild.stdout) {
    gatewayChild.stdout.on('data', (d) => {
      process.stdout.write('[gateway] ' + d.toString());
    });
  }
  if (gatewayChild.stderr) {
    gatewayChild.stderr.on('data', (d) => {
      process.stderr.write('[gateway] ' + d.toString());
    });
  }
  gatewayChild.on('exit', (code, signal) => {
    console.log('[gateway] exited code=' + code + ' signal=' + signal);
    gatewayChild = null;
  });
  gatewayChild.on('error', (err) => {
    console.error('[gateway] error:', err);
  });
}

function stopGateway() {
  if (gatewayChild && !gatewayChild.killed) {
    try { gatewayChild.kill(); } catch (_) {}
    gatewayChild = null;
  }
}

app.whenReady().then(startGateway);
app.on('will-quit', stopGateway);
app.on('quit', stopGateway);
process.on('exit', stopGateway);
process.on('SIGINT', () => { stopGateway(); process.exit(0); });
process.on('SIGTERM', () => { stopGateway(); process.exit(0); });

// 加载原始 main 入口
require('./main.cjs');
`;
  fs.writeFileSync(path.join(desktopElectronDir, 'main-prod.cjs'), prodEntryContent);
  ok('main-prod.cjs 已生成');

  // -------------------------------------------------------------
  // 7. 生成 electron-builder 配置
  // -------------------------------------------------------------
  step('生成 electron-builder 配置');

  // 创建平台输出目录
  mkdirp(platformReleaseDir);

  const builderConfig = {
    appId: 'com.xyxandwxx.power-claw-bot',
    productName: 'Power Claw Bot',
    copyright: 'Copyright © xyxandwxx',
    directories: {
      output: path.relative(desktopDir, platformReleaseDir).replace(/\\/g, '/'),
      buildResources: 'public',
    },
    extraMetadata: {
      main: 'dist-electron/main-prod.cjs',
    },
    asar: true,
    files: [
      'dist/**/*',
      'dist-electron/**/*',
      'package.json',
      '!**/src/**',
      '!**/*.ts',
      '!**/*.tsx',
      '!**/*.map',
      '!**/*.d.ts',
      '!**/tsconfig*.json',
      '!**/*.tsbuildinfo',
      '!electron/**',
      '!**/node_modules/*/{CHANGELOG.md,README.md,README,readme.md,readme}',
      '!**/node_modules/*/{test,__tests__,tests,powered-test,example,examples}',
    ],
    extraResources: [
      {
        from: path.relative(desktopDir, gatewayStagingDir).replace(/\\/g, '/'),
        to: 'gateway',
        filter: [
          '**/*',
          '!**/*.go',
          '!**/.git/**',
        ],
      },
    ],
    win: {
      icon: 'public/power-claw-bot.png',
      target: (() => {
        const all = [
          { target: 'nsis', arch: ['x64'] },
          { target: 'portable', arch: ['x64'] },
        ];
        if (opts.target === 'installer') return [all[0]];
        if (opts.target === 'portable') return [all[1]];
        return all;
      })(),
      artifactName: '${productName}-${version}-${arch}-setup.${ext}',
    },
    nsis: {
      oneClick: false,
      perMachine: false,
      allowElevation: true,
      allowToChangeInstallationDirectory: true,
      createDesktopShortcut: true,
      createStartMenuShortcut: true,
      shortcutName: 'Power Claw Bot',
      artifactName: '${productName}-${version}-${arch}-setup.${ext}',
    },
    portable: {
      artifactName: '${productName}-${version}-${arch}-portable.${ext}',
    },
  };

  fs.writeFileSync(builderConfigPath, JSON.stringify(builderConfig, null, 2));
  ok(`配置已写入 ${builderConfigPath}`);

  if (opts.onlyStage) {
    section('已完成 staging（--only-stage），跳过 electron-builder');
    log(`Gateway staging: ${gatewayStagingDir}`, colors.cyan);
    log(`Builder config:  ${builderConfigPath}`, colors.cyan);
    return;
  }

  // -------------------------------------------------------------
  // 8. 调用 electron-builder 生成安装版与免安装版
  // -------------------------------------------------------------
  const targetLabel = opts.target === 'installer'
    ? 'NSIS 安装版'
    : opts.target === 'portable'
      ? 'Portable 免安装版'
      : 'NSIS 安装版 + Portable 免安装版';
  step(`调用 electron-builder 打包（${targetLabel}）`);

  // Windows 下预热 winCodeSign 缓存
  prepareWinCodeSignCache();

  // 使用 npmmirror 镜像下载 electron-builder 所需的二进制
  const builderEnv = Object.assign({}, process.env, {
    ELECTRON_BUILDER_BINARIES_MIRROR: 'https://npmmirror.com/mirrors/electron-builder-binaries/',
    ELECTRON_MIRROR: process.env.ELECTRON_MIRROR || 'https://npmmirror.com/mirrors/electron/',
    CSC_IDENTITY_AUTO_DISCOVERY: 'false',
  });

  exec(
    `pnpm exec electron-builder --win --config "${builderConfigPath}"`,
    { cwd: desktopDir, env: builderEnv }
  );
  ok('electron-builder 打包完成');

  // -------------------------------------------------------------
  // 9. 列出产物
  // -------------------------------------------------------------
  section('发布完成');
  if (fs.existsSync(platformReleaseDir)) {
    const artifacts = fs.readdirSync(platformReleaseDir).filter((f) => {
      const ext = path.extname(f).toLowerCase();
      return ext === '.exe' || ext === '.msi' || ext === '.zip' || ext === '.7z';
    });
    if (artifacts.length === 0) {
      warn('未在输出目录中发现常见产物文件');
    } else {
      log('产物列表:', colors.cyan);
      for (const f of artifacts) {
        const stat = fs.statSync(path.join(platformReleaseDir, f));
        const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
        log(`  - ${f}  (${sizeMB} MB)`, colors.green);
      }
    }
    log(`\n输出目录: ${platformReleaseDir}`, colors.bright);
  } else {
    warn(`输出目录不存在: ${platformReleaseDir}`);
  }

} catch (err) {
  error('\n发布失败');
  console.error(err);
  process.exit(1);
} finally {
  // 清理临时配置文件（不影响 staging 与产物）
  if (fs.existsSync(builderConfigPath)) {
    try { fs.unlinkSync(builderConfigPath); } catch (_) {}
  }
}
