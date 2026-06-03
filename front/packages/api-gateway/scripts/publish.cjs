#!/usr/bin/env node

/**
 * API Gateway 组件发布脚本
 * 跨平台支持，自动递增版本号并发布到 CNB registry
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

// 颜色定义（支持 Windows 和 Unix）
const colors = {
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m'
};

// CNB Registry 配置
const REGISTRY_CONFIG = {
  registry: 'https://npm.cnb.cool/brain-cook/api-gateway/-/packages/',
  authToken: '3lay1064hJeRsIiLMeMK4H4TJWB'
};

// 包目录
const PACKAGE_DIR = path.resolve(__dirname, '..');
const PACKAGE_JSON_PATH = path.join(PACKAGE_DIR, 'package.json');

// 创建 readline 接口
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// 工具函数
const log = {
  info: (msg) => console.log(`${colors.blue}[INFO]${colors.reset} ${msg}`),
  success: (msg) => console.log(`${colors.green}[SUCCESS]${colors.reset} ${msg}`),
  warn: (msg) => console.log(`${colors.yellow}[WARN]${colors.reset} ${msg}`),
  error: (msg) => console.log(`${colors.red}[ERROR]${colors.reset} ${msg}`)
};

// 询问用户输入
function ask(question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
}

// 执行命令
function exec(command, options = {}) {
  try {
    return execSync(command, {
      cwd: PACKAGE_DIR,
      stdio: 'inherit',
      encoding: 'utf-8',
      ...options
    });
  } catch (error) {
    throw new Error(`命令执行失败: ${command}`);
  }
}

// 读取 package.json
function readPackageJson() {
  return JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf-8'));
}

// 写入 package.json
function writePackageJson(data) {
  fs.writeFileSync(PACKAGE_JSON_PATH, JSON.stringify(data, null, 2) + '\n');
}

// 解析版本号
function parseVersion(version) {
  const parts = version.split('.').map(Number);
  return {
    major: parts[0] || 0,
    minor: parts[1] || 0,
    patch: parts[2] || 0
  };
}

// 递增版本号
function incrementVersion(version, type) {
  const { major, minor, patch } = parseVersion(version);

  switch (type) {
    case 'patch':
      return `${major}.${minor}.${patch + 1}`;
    case 'minor':
      return `${major}.${minor + 1}.0`;
    case 'major':
      return `${major + 1}.0.0`;
    default:
      return version;
  }
}

// 验证版本号格式
function isValidVersion(version) {
  return /^\d+\.\d+\.\d+$/.test(version);
}

// 检查是否有未提交的更改
function hasUncommittedChanges() {
  try {
    const result = execSync('git status --porcelain', {
      cwd: PACKAGE_DIR,
      encoding: 'utf-8'
    });
    return result.trim().length > 0;
  } catch {
    return false;
  }
}

// 主函数
async function main() {
  console.log('\n========================================');
  console.log('  API Gateway 组件发布脚本');
  console.log('========================================\n');

  // 切换到包目录
  process.chdir(PACKAGE_DIR);

  // 检查未提交的更改
  if (hasUncommittedChanges()) {
    log.warn('存在未提交的更改');
    const continueAnswer = await ask('是否继续发布? (y/N): ');
    if (continueAnswer.toLowerCase() !== 'y') {
      log.info('发布已取消');
      process.exit(0);
    }
  }

  // 读取当前版本
  const pkg = readPackageJson();
  const currentVersion = pkg.version;
  log.info(`当前版本: ${colors.yellow}${currentVersion}${colors.reset}`);

  // 版本递增选项
  const { major, minor, patch } = parseVersion(currentVersion);
  console.log('\n请选择版本递增类型:');
  console.log(`  1) patch (${major}.${minor}.${patch + 1})`);
  console.log(`  2) minor (${major}.${minor + 1}.0)`);
  console.log(`  3) major (${major + 1}.0.0)`);
  console.log('  4) 自定义版本号');

  const choice = await ask('\n请选择 [1-4]: ');

  let newVersion;
  switch (choice) {
    case '1':
      newVersion = incrementVersion(currentVersion, 'patch');
      break;
    case '2':
      newVersion = incrementVersion(currentVersion, 'minor');
      break;
    case '3':
      newVersion = incrementVersion(currentVersion, 'major');
      break;
    case '4':
      newVersion = await ask('请输入新版本号: ');
      if (!isValidVersion(newVersion)) {
        log.error('无效的版本号格式');
        process.exit(1);
      }
      break;
    default:
      log.error('无效的选择');
      process.exit(1);
  }

  console.log(`\n新版本号: ${colors.green}${newVersion}${colors.reset}`);

  // 确认发布
  const confirmAnswer = await ask('\n确认发布? (y/N): ');
  if (confirmAnswer.toLowerCase() !== 'y') {
    log.info('发布已取消');
    process.exit(0);
  }

  // 更新版本号
  log.info('更新版本号...');
  pkg.version = newVersion;
  writePackageJson(pkg);

  try {
    // 构建项目
    log.info('构建项目...');
    exec('npm run build');
    log.success('构建成功');

    // 配置 registry 认证（写入用户主目录的 .npmrc）
    log.info('配置 registry...');
    const os = require('os');
    const userNpmrcPath = path.join(os.homedir(), '.npmrc');
    let npmrcContent = '';

    // 读取现有的 .npmrc 内容
    if (fs.existsSync(userNpmrcPath)) {
      npmrcContent = fs.readFileSync(userNpmrcPath, 'utf-8');
    }

    // 添加或更新 registry 配置
    const registryLine = `registry=${REGISTRY_CONFIG.registry}`;
    const authTokenLine = `//npm.cnb.cool/brain-cook/api-gateway/-/packages/:_authToken=${REGISTRY_CONFIG.authToken}`;
    const alwaysAuthLine = 'always-auth=true';

    // 更新配置
    if (npmrcContent.includes('registry=')) {
      npmrcContent = npmrcContent.replace(/registry=.*/, registryLine);
    } else {
      npmrcContent = registryLine + '\n' + npmrcContent;
    }

    if (npmrcContent.includes('//npm.cnb.cool/brain-cook/api-gateway/-/packages/:_authToken=')) {
      npmrcContent = npmrcContent.replace(/\/\/npm\.cnb\.cool\/brain-cook\/api-gateway\/-\/packages\/:_authToken=.*/, authTokenLine);
    } else {
      npmrcContent = authTokenLine + '\n' + npmrcContent;
    }

    if (!npmrcContent.includes('always-auth=true')) {
      npmrcContent = alwaysAuthLine + '\n' + npmrcContent;
    }

    fs.writeFileSync(userNpmrcPath, npmrcContent);
    log.success('Registry 配置完成');

    // 发布到 registry（跳过 prepare 脚本，明确指定 registry）
    log.info('发布到 registry...');
    exec(`npm publish --ignore-scripts --registry=${REGISTRY_CONFIG.registry}`);
    log.success('发布成功');

    console.log('\n========================================');
    console.log('  发布成功!');
    console.log(`  版本: ${currentVersion} -> ${newVersion}`);
    console.log('========================================\n');

    // 提交版本更新
    const commitAnswer = await ask('是否提交版本更新到 git? (y/N): ');
    if (commitAnswer.toLowerCase() === 'y') {
      exec('git add package.json');
      exec(`git commit -m "chore: bump api-gateway version to ${newVersion}"`);
      log.success('版本更新已提交');
    }

  } catch (error) {
    log.error(error.message);

    // 恢复版本号
    log.info('恢复版本号...');
    pkg.version = currentVersion;
    writePackageJson(pkg);

    process.exit(1);
  } finally {
    rl.close();
  }
}

// 运行主函数
main().catch((error) => {
  log.error(error.message);
  rl.close();
  process.exit(1);
});
