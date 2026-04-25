/**
 * 桌面端发布脚本
 *
 * 功能：
 *   1. 构建并发布桌面版本（Electron）
 *   2. 把 packages/gateway 服务连同所有 workspace 依赖一起打包进 Electron 资源中，
 *      由 Electron 主进程在生产环境中启动
 *   3. 仅打包编译产物（dist），不包含任何 src 源码、.d.ts、tsconfig 等
 *   4. 通过 electron-builder 同时产出 NSIS 安装版与 portable 免安装版
 *
 * 用法：
 *   node scripts/publish_desktop.js
 *   node scripts/publish_desktop.js --skip-build      # 跳过 workspace 构建
 *   node scripts/publish_desktop.js --skip-install    # 跳过 gateway 生产依赖安装
 *   node scripts/publish_desktop.js --only-stage      # 只做 staging，不调用 electron-builder
 */

'use strict';

const fs = require('fs');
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

// ---------- 命令行参数 ----------
const args = process.argv.slice(2);
const opts = {
  skipBuild: args.includes('--skip-build'),
  skipInstall: args.includes('--skip-install'),
  onlyStage: args.includes('--only-stage'),
};

// ---------- 路径常量 ----------
const rootDir = path.resolve(__dirname, '..');
const desktopDir = path.join(rootDir, 'packages', 'desktop');
// gateway 资源 staging（会被 electron-builder 通过 extraResources 拷贝到安装包）
const gatewayStagingDir = path.join(desktopDir, 'release-gateway');
// electron-builder 的产物目录
const releaseOutDir = path.join(desktopDir, 'release');
// electron-builder 配置文件（脚本运行时生成，运行结束后删除）
const builderConfigPath = path.join(desktopDir, 'electron-builder.generated.json');

// gateway 需要的所有 workspace 本地依赖（保持与 pack-for-deploy.js 一致）
const localPackages = [
  'common',
  'ai',
  'embed',
  'env',
  'execute',
  'mcps',
  'impls',
  'api-gateway',
  'memory',
  'prompt',
  'rag',
  'auto-compact',
  'node-manager',
  'python-manager',
];

// ---------- shell 工具 ----------
function exec(cmd, options = {}) {
  log(`  $ ${cmd}`, colors.yellow);
  execSync(cmd, { stdio: 'inherit', shell: true, ...options });
}

function rmrf(target) {
  if (!fs.existsSync(target)) return;
  fs.rmSync(target, { recursive: true, force: true });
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

// 处理 file: / workspace: 协议为 workspace:* 以便 pnpm 解析
function processDeps(deps) {
  if (!deps) return deps;
  const result = {};
  for (const [name, version] of Object.entries(deps)) {
    if (typeof version === 'string' && version.startsWith('file:')) {
      result[name] = 'workspace:*';
    } else {
      result[name] = version;
    }
  }
  return result;
}

// ---------- 主流程 ----------
section('Power Claw Bot 桌面端发布脚本');

log(`项目根目录: ${rootDir}`);
log(`桌面端目录: ${desktopDir}`);
log(`Gateway Staging: ${gatewayStagingDir}`);
log(`输出目录: ${releaseOutDir}`);
log(`参数: ${JSON.stringify(opts)}`);

try {
  // -------------------------------------------------------------
  // 1. 构建所有 workspace 包（gateway + 所有依赖 + desktop 的工作区依赖）
  // -------------------------------------------------------------
  if (!opts.skipBuild) {
    step('构建所有 workspace 包（pnpm -r build）');
    exec('pnpm -r --workspace-concurrency=1 --no-bail run build', { cwd: rootDir });
    ok('workspace 构建完成');
  } else {
    warn('已跳过 workspace 构建（--skip-build）');
  }

  // -------------------------------------------------------------
  // 2. 清理旧的 staging / 输出目录
  // -------------------------------------------------------------
  step('清理旧的 staging / 输出 / 配置');
  rmrf(gatewayStagingDir);
  rmrf(releaseOutDir);
  rmrf(builderConfigPath);
  ok('清理完成');

  // -------------------------------------------------------------
  // 3. 把 gateway + 所有 workspace 依赖 staging 到 release-gateway
  //    （只复制 dist，不复制 src）
  // -------------------------------------------------------------
  step('Staging Gateway 服务（仅保留编译产物，不含 src）');

  mkdirp(gatewayStagingDir);
  mkdirp(path.join(gatewayStagingDir, 'packages'));

  // 3.1 gateway 本身
  const gatewaySrcDir = path.join(rootDir, 'packages', 'gateway');
  const gatewayDistSrc = path.join(gatewaySrcDir, 'dist');
  if (!fs.existsSync(gatewayDistSrc)) {
    throw new Error(`gateway dist 不存在: ${gatewayDistSrc}，请先执行构建`);
  }
  const gatewayDestDir = path.join(gatewayStagingDir, 'packages', 'gateway');
  copyDir(gatewayDistSrc, path.join(gatewayDestDir, 'dist'), isShippableDistFile);

  // 重写 gateway 的 package.json：去除构建相关脚本与 devDependencies
  const gatewayPkg = JSON.parse(
    fs.readFileSync(path.join(gatewaySrcDir, 'package.json'), 'utf-8')
  );
  if (gatewayPkg.scripts) {
    delete gatewayPkg.scripts.build;
    delete gatewayPkg.scripts.prepare;
    delete gatewayPkg.scripts.dev;
  }
  // devDependencies 中的本地 workspace 包并入 dependencies
  if (gatewayPkg.devDependencies) {
    for (const [name, version] of Object.entries(gatewayPkg.devDependencies)) {
      if (name.startsWith('@xyxandwxx/') && typeof version === 'string' && version.startsWith('file:')) {
        gatewayPkg.dependencies = gatewayPkg.dependencies || {};
        gatewayPkg.dependencies[name] = 'workspace:*';
      }
    }
  }
  gatewayPkg.dependencies = processDeps(gatewayPkg.dependencies);
  delete gatewayPkg.devDependencies;
  fs.writeFileSync(
    path.join(gatewayDestDir, 'package.json'),
    JSON.stringify(gatewayPkg, null, 2)
  );
  ok('gateway 已 staging');

  // 3.2 所有 workspace 本地依赖
  for (const pkgName of localPackages) {
    const pkgSrcDir = path.join(rootDir, 'packages', pkgName);
    if (!fs.existsSync(pkgSrcDir)) {
      warn(`跳过不存在的依赖包: ${pkgName}`);
      continue;
    }
    const pkgDistSrc = path.join(pkgSrcDir, 'dist');
    if (!fs.existsSync(pkgDistSrc)) {
      warn(`${pkgName} 没有 dist，跳过`);
      continue;
    }
    const pkgDestDir = path.join(gatewayStagingDir, 'packages', pkgName);
    copyDir(pkgDistSrc, path.join(pkgDestDir, 'dist'), isShippableDistFile);

    // ai 包额外保留 default_agents 目录（运行时资源）
    if (pkgName === 'ai') {
      const defaultAgentsSrc = path.join(pkgSrcDir, 'default_agents');
      if (fs.existsSync(defaultAgentsSrc)) {
        copyDir(defaultAgentsSrc, path.join(pkgDestDir, 'default_agents'));
      }
    }

    // embed 包额外保留 python 子目录（嵌入服务），并按 .gitignore 过滤
    if (pkgName === 'embed') {
      const pythonSrc = path.join(pkgSrcDir, 'python');
      if (fs.existsSync(pythonSrc)) {
        const pyIgnore = path.join(pythonSrc, '.gitignore');
        const ignorePatterns = fs.existsSync(pyIgnore)
          ? fs.readFileSync(pyIgnore, 'utf-8')
              .split(/\r?\n/)
              .map(s => s.trim())
              .filter(s => s && !s.startsWith('#'))
          : [];
        copyDir(pythonSrc, path.join(pkgDestDir, 'python'), (filePath) => {
          const rel = path.relative(pythonSrc, filePath).replace(/\\/g, '/');
          const parts = rel.split('/');
          for (const pat of ignorePatterns) {
            const p = pat.replace(/\/$/, '');
            if (parts.includes(p)) return false;
            if (rel === p) return false;
            if (p.startsWith('*.')) {
              const ext = p.slice(1);
              if (rel.endsWith(ext)) return false;
            }
          }
          return true;
        });
      }
    }

    // 重写 package.json
    const pkgJsonPath = path.join(pkgSrcDir, 'package.json');
    const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'));
    if (pkgJson.scripts) {
      delete pkgJson.scripts.build;
      delete pkgJson.scripts.prepare;
      delete pkgJson.scripts.dev;
    }
    if (pkgJson.devDependencies) {
      for (const [name, version] of Object.entries(pkgJson.devDependencies)) {
        if (name.startsWith('@xyxandwxx/') && typeof version === 'string' && version.startsWith('file:')) {
          pkgJson.dependencies = pkgJson.dependencies || {};
          pkgJson.dependencies[name] = 'workspace:*';
        }
      }
    }
    pkgJson.dependencies = processDeps(pkgJson.dependencies);
    delete pkgJson.devDependencies;
    fs.writeFileSync(
      path.join(pkgDestDir, 'package.json'),
      JSON.stringify(pkgJson, null, 2)
    );
    ok(`${pkgName} 已 staging`);
  }

  // 3.3 在 staging 根目录写 workspace 配置（供 pnpm install --prod 使用）
  step('生成 staging 根 package.json / pnpm-workspace.yaml / .npmrc');
  fs.writeFileSync(
    path.join(gatewayStagingDir, 'package.json'),
    JSON.stringify({
      name: 'power-claw-bot-desktop-runtime',
      version: '1.0.0',
      private: true,
      description: 'Bundled gateway runtime for desktop app',
      workspaces: ['packages/*'],
      packageManager: 'pnpm@10.31.0',
    }, null, 2)
  );
  fs.writeFileSync(
    path.join(gatewayStagingDir, 'pnpm-workspace.yaml'),
    `packages:\n  - 'packages/*'\n`
  );

  // 复制 .npmrc 并强制 hoist，避免运行时找不到模块
  const rootNpmrc = path.join(rootDir, '.npmrc');
  let npmrc = fs.existsSync(rootNpmrc) ? fs.readFileSync(rootNpmrc, 'utf-8') : '';
  if (!npmrc.includes('shamefully-hoist')) {
    npmrc += '\nshamefully-hoist=true\npublic-hoist-pattern[]=*\n';
  }
  fs.writeFileSync(path.join(gatewayStagingDir, '.npmrc'), npmrc);
  ok('staging 根配置已生成');

  // -------------------------------------------------------------
  // 4. 在 staging 中安装生产依赖
  // -------------------------------------------------------------
  if (!opts.skipInstall) {
    step('安装 gateway 生产依赖（pnpm install --prod）');
    exec('pnpm install --prod --shamefully-hoist --ignore-scripts', { cwd: gatewayStagingDir });
    ok('生产依赖安装完成');
  } else {
    warn('已跳过依赖安装（--skip-install），生产环境需手动安装');
  }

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
  // 6. 生成生产环境 Electron 入口（gateway 启动器 + 加载原 main.cjs）
  // -------------------------------------------------------------
  step('生成生产环境 Electron 入口 dist-electron/main-prod.cjs');

  const prodEntryContent = `/**
 * 生产环境 Electron 入口（由 publish_desktop.js 自动生成）
 *
 * 启动流程：
 *   1. 通过 child_process.fork + ELECTRON_RUN_AS_NODE，使用 Electron 自带的 Node 运行
 *      位于 process.resourcesPath/gateway 中的 gateway 服务
 *   2. 加载原始 main.cjs，由其负责创建 BrowserWindow
 *   3. app 退出时同步关闭 gateway 子进程
 */
'use strict';

const path = require('path');
const { app } = require('electron');
const { fork } = require('child_process');

let gatewayChild = null;

function resolveGatewayPaths() {
  // 仅在 packaged（安装/便携包）情况下从 resources/gateway 启动
  if (!app.isPackaged) return null;
  const base = path.join(process.resourcesPath, 'gateway');
  return {
    cwd: base,
    script: path.join(base, 'packages', 'gateway', 'dist', 'index.js'),
  };
}

function startGateway() {
  const cfg = resolveGatewayPaths();
  if (!cfg) {
    console.log('[gateway] 非 packaged 环境，跳过内置 gateway 启动');
    return;
  }
  console.log('[gateway] 启动:', cfg.script);

  gatewayChild = fork(cfg.script, [], {
    cwd: cfg.cwd,
    env: Object.assign({}, process.env, {
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
    }),
    stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
    silent: true,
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
  // 7. 生成 electron-builder 配置（仅打包 dist/dist-electron，排除 src）
  // -------------------------------------------------------------
  step('生成 electron-builder 配置');

  const builderConfig = {
    appId: 'com.xyxandwxx.power-claw-bot',
    productName: 'Power Claw Bot',
    copyright: 'Copyright © xyxandwxx',
    directories: {
      output: path.relative(desktopDir, releaseOutDir).replace(/\\/g, '/'),
      buildResources: 'public',
    },
    // 由生成的 main-prod.cjs 作为入口（不修改源 package.json）
    extraMetadata: {
      main: 'dist-electron/main-prod.cjs',
    },
    asar: true,
    // 应用包内只保留构建产物，绝不包含 src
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
    // gateway 服务作为 extraResources，运行时位于 process.resourcesPath/gateway
    extraResources: [
      {
        from: path.relative(desktopDir, gatewayStagingDir).replace(/\\/g, '/'),
        to: 'gateway',
        filter: [
          '**/*',
          '!**/src/**',
          '!**/*.ts',
          '!**/*.tsx',
          '!**/*.d.ts',
          '!**/*.map',
          '!**/*.tsbuildinfo',
          '!**/tsconfig*.json',
          '!**/.gitignore',
          '!**/.git/**',
        ],
      },
    ],
    win: {
      target: [
        { target: 'nsis', arch: ['x64'] },
        { target: 'portable', arch: ['x64'] },
      ],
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
  step('调用 electron-builder 打包（NSIS 安装版 + Portable 免安装版）');
  // 通过 pnpm exec 调用 desktop 包内的 electron-builder
  exec(
    `pnpm exec electron-builder --win --config "${builderConfigPath}"`,
    { cwd: desktopDir }
  );
  ok('electron-builder 打包完成');

  // -------------------------------------------------------------
  // 9. 列出产物
  // -------------------------------------------------------------
  section('发布完成');
  if (fs.existsSync(releaseOutDir)) {
    const artifacts = fs.readdirSync(releaseOutDir).filter((f) => {
      const ext = path.extname(f).toLowerCase();
      return ext === '.exe' || ext === '.msi' || ext === '.zip' || ext === '.7z';
    });
    if (artifacts.length === 0) {
      warn('未在输出目录中发现常见产物文件');
    } else {
      log('产物列表:', colors.cyan);
      for (const f of artifacts) {
        const stat = fs.statSync(path.join(releaseOutDir, f));
        const sizeMB = (stat.size / 1024 / 1024).toFixed(2);
        log(`  - ${f}  (${sizeMB} MB)`, colors.green);
      }
    }
    log(`\n输出目录: ${releaseOutDir}`, colors.bright);
  } else {
    warn(`输出目录不存在: ${releaseOutDir}`);
  }

} catch (err) {
  log('\n✗ 发布失败', colors.red);
  console.error(err);
  process.exit(1);
} finally {
  // 清理临时配置文件（不影响 staging 与产物）
  if (fs.existsSync(builderConfigPath)) {
    try { fs.unlinkSync(builderConfigPath); } catch (_) {}
  }
}
