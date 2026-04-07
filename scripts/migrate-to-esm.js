/**
 * 迁移所有本地包到 ES Module
 *
 * 执行步骤：
 * 1. 修改所有 package.json 添加 "type": "module"
 * 2. 修改所有 tsconfig.json 改为 ES2022 模块
 * 3. 更新 @xyxandwxx/transport 到最新版本
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

// 需要迁移的包
const packages = [
  'gateway',
  'common',
  'ai',
  'embed',
  'env',
  'execute',
  'mcps',
  'prompt',
  'rag',
  'autoCompact',
  'node-manager',
  'python-manager',
  'web-ui',
];

const rootDir = path.resolve(__dirname, '..');

log('\n========================================', colors.blue);
log('  ES Module 迁移脚本', colors.blue);
log('========================================\n', colors.blue);

try {
  // 步骤 1: 修改所有 package.json
  log('→ 步骤 1: 修改 package.json', colors.blue);

  for (const pkg of packages) {
    const pkgPath = path.join(rootDir, 'packages', pkg);
    const packageJsonPath = path.join(pkgPath, 'package.json');

    if (!fs.existsSync(packageJsonPath)) {
      log(`  ⚠ 跳过不存在的包: ${pkg}`, colors.yellow);
      continue;
    }

    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));

    // web-ui 已经是 ES Module (type: "module" in vite projects)
    if (pkg === 'web-ui') {
      log(`  ✓ ${pkg} (已是 ES Module)`, colors.green);
      continue;
    }

    // 添加 type: module
    if (packageJson.type !== 'module') {
      packageJson.type = 'module';
      fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
      log(`  ✓ ${pkg}`, colors.green);
    } else {
      log(`  ✓ ${pkg} (已是 ES Module)`, colors.green);
    }
  }

  // 步骤 2: 修改所有 tsconfig.json
  log('\n→ 步骤 2: 修改 TypeScript 配置', colors.blue);

  for (const pkg of packages) {
    if (pkg === 'web-ui') continue; // web-ui 使用 Vite，跳过

    const pkgPath = path.join(rootDir, 'packages', pkg);
    const tsconfigPath = path.join(pkgPath, 'tsconfig.json');

    if (!fs.existsSync(tsconfigPath)) {
      log(`  ⚠ 跳过没有 tsconfig 的包: ${pkg}`, colors.yellow);
      continue;
    }

    let tsconfig = fs.readFileSync(tsconfigPath, 'utf-8');

    // 移除注释（简单处理）
    const lines = tsconfig.split('\n');
    let inCommentBlock = false;
    const cleanedLines = lines.filter(line => {
      const trimmed = line.trim();
      if (trimmed.startsWith('/*')) inCommentBlock = true;
      if (inCommentBlock) {
        if (trimmed.endsWith('*/')) inCommentBlock = false;
        return false;
      }
      if (trimmed.startsWith('//')) return false;
      return true;
    });

    try {
      tsconfig = cleanedLines.join('\n');
      // 移除尾部逗号
      tsconfig = tsconfig.replace(/,(\s*[}\]])/g, '$1');

      const config = JSON.parse(tsconfig);

      if (!config.compilerOptions) {
        log(`  ⚠ ${pkg}: 无 compilerOptions`, colors.yellow);
        continue;
      }

      // 修改为 ES Module 配置
      config.compilerOptions.module = 'ES2022';
      config.compilerOptions.target = config.compilerOptions.target || 'ES2022';
      config.compilerOptions.moduleResolution = 'Bundler';

      // 添加 esModuleInterop 如果不存在
      if (config.compilerOptions.esModuleInterop === undefined) {
        config.compilerOptions.esModuleInterop = true;
      }

      fs.writeFileSync(tsconfigPath, JSON.stringify(config, null, 2) + '\n');
      log(`  ✓ ${pkg}`, colors.green);
    } catch (error) {
      log(`  ✗ ${pkg}: 解析失败 - ${error.message}`, colors.red);
    }
  }

  // 步骤 3: 更新 @xyxandwxx/transport
  log('\n→ 步骤 3: 更新 @xyxandwxx/transport', colors.blue);

  // 更新 gateway 的依赖
  const gatewayPackageJsonPath = path.join(rootDir, 'packages', 'gateway', 'package.json');
  if (fs.existsSync(gatewayPackageJsonPath)) {
    const gatewayPackageJson = JSON.parse(fs.readFileSync(gatewayPackageJsonPath, 'utf-8'));
    if (gatewayPackageJson.dependencies && gatewayPackageJson.dependencies['@xyxandwxx/transport']) {
      gatewayPackageJson.dependencies['@xyxandwxx/transport'] = '^0.1.0';
      fs.writeFileSync(gatewayPackageJsonPath, JSON.stringify(gatewayPackageJson, null, 2) + '\n');
      log('  ✓ 更新 gateway 的 transport 依赖到 ^0.1.0', colors.green);
    }
  }

  // 步骤 4: 安装依赖
  log('\n→ 步骤 4: 安装依赖', colors.blue);
  try {
    execSync('pnpm install', { cwd: rootDir, stdio: 'inherit' });
    log('  ✓ 依赖安装完成', colors.green);
  } catch (error) {
    log('  ✗ 依赖安装失败', colors.red);
    throw error;
  }

  log('\n========================================', colors.green);
  log('  ✓ ES Module 迁移完成！', colors.green);
  log('========================================\n', colors.green);

  log('📝 后续步骤:', colors.yellow);
  log('  1. 运行 pnpm build 重新编译所有包');
  log('  2. 检查是否有导入语句需要添加 .js 扩展名');
  log('  3. 测试应用是否正常运行\n');

} catch (error) {
  log('\n✗ 迁移失败:', colors.red);
  console.error(error);
  process.exit(1);
}
