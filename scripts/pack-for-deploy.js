/**
 * 打包脚本 - 将项目打包到 publish 目录，可直接部署到服务器
 *
 * 处理要点：
 * 1. 构建所有依赖包和主应用
 * 2. 复制必要的文件和依赖
 * 3. 处理 workspace 本地依赖（file:）
 * 4. 生成可直接运行的包
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// 用于解析 .gitignore 的简单实现
function parseGitignore(gitignorePath) {
  if (!fs.existsSync(gitignorePath)) {
    return [];
  }

  const content = fs.readFileSync(gitignorePath, 'utf-8');
  const patterns = content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#')) // 过滤空行和注释
    .map((pattern) => {
      // 处理目录模式（以 / 结尾）
      if (pattern.endsWith('/')) {
        return { pattern: pattern.slice(0, -1), isDir: true };
      }
      return { pattern, isDir: false };
    });

  return patterns;
}

// 检查路径是否匹配 gitignore 规则
function matchesGitignore(relativePath, patterns) {
  const normalizedPath = relativePath.replace(/\\/g, '/');
  const parts = normalizedPath.split('/');

  for (const { pattern, isDir } of patterns) {
    // 精确匹配
    if (pattern === normalizedPath) {
      return true;
    }

    // 通配符匹配
    if (pattern.includes('*')) {
      const regex = new RegExp(
        '^' + pattern.replace(/\./g, '\\.').replace(/\*/g, '.*') + '$'
      );
      if (regex.test(normalizedPath)) {
        return true;
      }
      // 检查路径的每个部分
      if (parts.some((part) => regex.test(part))) {
        return true;
      }
    }

    // 目录匹配
    if (isDir && parts.includes(pattern)) {
      return true;
    }

    // 检查路径中是否包含模式
    if (parts.some((part) => part === pattern)) {
      return true;
    }

    // 扩展名匹配
    if (pattern.startsWith('*.')) {
      const ext = pattern.slice(1);
      if (normalizedPath.endsWith(ext)) {
        return true;
      }
    }
  }

  return false;
}

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function exec(command, description) {
  log(`\n→ ${description}`, colors.blue);
  try {
    execSync(command, { stdio: 'inherit' });
    log(`✓ ${description} - 完成`, colors.green);
  } catch (error) {
    log(`✗ ${description} - 失败`, colors.red);
    throw error;
  }
}

function copyRecursive(src, dest, filter = null) {
  const stats = fs.statSync(src);

  if (stats.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    const entries = fs.readdirSync(src);
    for (const entry of entries) {
      copyRecursive(path.join(src, entry), path.join(dest, entry), filter);
    }
  } else {
    // 应用过滤器（如果有）
    if (filter && !filter(src)) {
      return;
    }
    fs.copyFileSync(src, dest);
  }
}

// 复制目录并应用 .gitignore 规则
function copyWithGitignore(src, dest, gitignorePatterns, baseDir) {
  const stats = fs.statSync(src);
  const relativePath = path.relative(baseDir, src);

  // 检查是否应该忽略
  if (relativePath && matchesGitignore(relativePath, gitignorePatterns)) {
    return;
  }

  if (stats.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    const entries = fs.readdirSync(src);
    for (const entry of entries) {
      copyWithGitignore(
        path.join(src, entry),
        path.join(dest, entry),
        gitignorePatterns,
        baseDir
      );
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

// 项目根目录
const rootDir = path.resolve(__dirname, '..');
const publishDir = path.join(rootDir, 'publish');

// 文件过滤器：排除 .d.ts 文件
const filterDtsFiles = (filePath) => !filePath.endsWith('.d.ts');

// 需要包含的本地依赖包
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

log('\n========================================', colors.bright);
log('  Power Claw Bot 打包脚本', colors.bright);
log('========================================\n', colors.bright);

try {
  // 步骤 1: 清理旧的 publish 目录（如果未被外部脚本处理）
  if (!process.env.SKIP_CLEAN && fs.existsSync(publishDir)) {
    log('→ 清理旧的 publish 目录', colors.blue);
    try {
      fs.rmSync(publishDir, { recursive: true, force: true });
      log('✓ 清理完成', colors.green);
    } catch (error) {
      log('⚠ 清理失败，尝试继续...', colors.yellow);
      // 尝试创建目录，如果已存在则忽略
    }
  }

  // 步骤 2: 创建目录结构
  log('\n→ 创建目录结构', colors.blue);
  fs.mkdirSync(publishDir, { recursive: true });
  fs.mkdirSync(path.join(publishDir, 'packages'), { recursive: true });
  fs.mkdirSync(path.join(publishDir, 'logs'), { recursive: true });
  fs.mkdirSync(path.join(publishDir, 'data'), { recursive: true });
  log('✓ 目录创建完成', colors.green);

  // 步骤 3: 清理所有 dist 目录（解决大小写缓存问题）
  log('\n→ 清理所有包的 dist 目录', colors.blue);
  const allPackages = ['gateway', 'web-ui', ...localPackages];
  for (const pkg of allPackages) {
    const distPath = path.join(rootDir, 'packages', pkg, 'dist');
    if (fs.existsSync(distPath)) {
      fs.rmSync(distPath, { recursive: true, force: true });
      log(`  ✓ 清理 ${pkg}/dist`, colors.green);
    }
  }
  log('✓ 清理完成', colors.green);

  // 步骤 4: 构建所有包（包括依赖）
  exec('pnpm -r --workspace-concurrency=1 --no-bail run build', '构建所有包');

  // 辅助函数：处理依赖关系，将 file: 协议改为 workspace:*
  function processDependencies(deps) {
    if (!deps) return deps;
    const processed = { ...deps };
    for (const [name, version] of Object.entries(processed)) {
      // 将本地 file: 依赖改为 workspace:*
      if (version.startsWith('file:')) {
        processed[name] = 'workspace:*';
      }
    }
    return processed;
  }

  // 步骤 4: 复制后端（gateway）
  log('\n→ 复制后端文件', colors.blue);
  const gatewaySource = path.join(rootDir, 'packages', 'gateway');
  const gatewayDest = path.join(publishDir, 'packages', 'gateway');

  // 复制 dist（排除 .d.ts 文件）
  copyRecursive(
    path.join(gatewaySource, 'dist'),
    path.join(gatewayDest, 'dist'),
    filterDtsFiles
  );

  // 读取并修改 package.json - 移除构建脚本
  const gatewayPkgJson = JSON.parse(
    fs.readFileSync(path.join(gatewaySource, 'package.json'), 'utf-8')
  );
  if (gatewayPkgJson.scripts) {
    delete gatewayPkgJson.scripts.build;
    delete gatewayPkgJson.scripts.prepare;
  }

  // 合并 devDependencies 中的 workspace 依赖到 dependencies
  if (gatewayPkgJson.devDependencies) {
    for (const [name, version] of Object.entries(gatewayPkgJson.devDependencies)) {
      if (name.startsWith('@xyxandwxx/') && version.startsWith('file:')) {
        if (!gatewayPkgJson.dependencies) {
          gatewayPkgJson.dependencies = {};
        }
        gatewayPkgJson.dependencies[name] = 'workspace:*';
      }
    }
  }

  // 处理 dependencies 中的 file: 协议
  gatewayPkgJson.dependencies = processDependencies(gatewayPkgJson.dependencies);

  delete gatewayPkgJson.devDependencies;

  fs.writeFileSync(
    path.join(gatewayDest, 'package.json'),
    JSON.stringify(gatewayPkgJson, null, 2)
  );

  log('✓ 后端文件复制完成', colors.green);

  // 步骤 5: 复制前端（web-ui）
  log('\n→ 复制前端文件', colors.blue);
  const webUISource = path.join(rootDir, 'packages', 'web-ui');
  const webUIDest = path.join(publishDir, 'packages', 'web-ui');

  copyRecursive(
    path.join(webUISource, 'dist'),
    path.join(webUIDest, 'dist'),
    filterDtsFiles
  );

  // 读取并修改 package.json - 移除构建脚本
  const webUIPkgJson = JSON.parse(
    fs.readFileSync(path.join(webUISource, 'package.json'), 'utf-8')
  );
  if (webUIPkgJson.scripts) {
    delete webUIPkgJson.scripts.build;
  }

  // 合并 devDependencies 中的 workspace 依赖到 dependencies
  if (webUIPkgJson.devDependencies) {
    for (const [name, version] of Object.entries(webUIPkgJson.devDependencies)) {
      if (name.startsWith('@xyxandwxx/') && version.startsWith('file:')) {
        if (!webUIPkgJson.dependencies) {
          webUIPkgJson.dependencies = {};
        }
        webUIPkgJson.dependencies[name] = 'workspace:*';
      }
    }
  }

  // 处理 dependencies 中的 file: 协议
  webUIPkgJson.dependencies = processDependencies(webUIPkgJson.dependencies);

  delete webUIPkgJson.devDependencies;

  fs.writeFileSync(
    path.join(webUIDest, 'package.json'),
    JSON.stringify(webUIPkgJson, null, 2)
  );

  log('✓ 前端文件复制完成', colors.green);

  // 步骤 6: 复制所有本地依赖包（仅编译后的代码）
  log('\n→ 复制本地依赖包（仅编译代码，不含源码）', colors.blue);

  for (const pkg of localPackages) {
    const pkgSource = path.join(rootDir, 'packages', pkg);
    const pkgDest = path.join(publishDir, 'packages', pkg);

    if (!fs.existsSync(pkgSource)) {
      log(`  ⚠ 跳过不存在的包: ${pkg}`, colors.yellow);
      continue;
    }

    // 仅复制 dist 目录（编译后的代码，排除 .d.ts 文件）
    const distSource = path.join(pkgSource, 'dist');
    if (fs.existsSync(distSource)) {
      copyRecursive(distSource, path.join(pkgDest, 'dist'), filterDtsFiles);
    } else {
      log(`  ⚠ ${pkg} 没有 dist 目录，跳过`, colors.yellow);
      continue;
    }

    // 对于 ai 包，额外复制 default_agents 目录
    if (pkg === 'ai') {
      const defaultAgentsSource = path.join(pkgSource, 'default_agents');
      if (fs.existsSync(defaultAgentsSource)) {
        const defaultAgentsDest = path.join(pkgDest, 'default_agents');
        copyRecursive(defaultAgentsSource, defaultAgentsDest);
        log(`  ✓ ${pkg}/default_agents`, colors.green);
      }
    }

    // 不复制 src 目录（源码）

    // 读取并修改 package.json - 移除 prepare 脚本
    const pkgJsonPath = path.join(pkgSource, 'package.json');
    const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'));

    // 移除会导致构建的脚本
    if (pkgJson.scripts) {
      delete pkgJson.scripts.prepare;
      delete pkgJson.scripts.build;
      delete pkgJson.scripts.dev;
    }

    // 合并 devDependencies 中的 workspace 依赖到 dependencies
    if (pkgJson.devDependencies) {
      for (const [name, version] of Object.entries(pkgJson.devDependencies)) {
        // 如果是本地 workspace 包（@xyxandwxx/*），移到 dependencies
        if (name.startsWith('@xyxandwxx/') && version.startsWith('file:')) {
          if (!pkgJson.dependencies) {
            pkgJson.dependencies = {};
          }
          pkgJson.dependencies[name] = 'workspace:*';
        }
      }
    }

    // 处理 dependencies 中的 file: 协议
    pkgJson.dependencies = processDependencies(pkgJson.dependencies);

    // 移除 devDependencies
    delete pkgJson.devDependencies;

    fs.writeFileSync(
      path.join(pkgDest, 'package.json'),
      JSON.stringify(pkgJson, null, 2)
    );

    log(`  ✓ ${pkg}`, colors.green);
  }

  // 步骤 7: 创建根 package.json
  log('\n→ 创建发布版 package.json', colors.blue);
  const publishPackageJson = {
    name: 'power-claw-bot-production',
    version: '1.0.0',
    private: true,
    description: 'Power Claw Bot Production Build',
    scripts: {
      start: 'node packages/gateway/dist/index.js',
      'pm2:start': 'pm2 start ecosystem.config.cjs',
      'pm2:stop': 'pm2 stop power-claw-bot',
      'pm2:restart': 'pm2 restart power-claw-bot',
      'pm2:delete': 'pm2 delete power-claw-bot',
      'pm2:logs': 'pm2 logs power-claw-bot',
    },
    workspaces: ['packages/*'],
    packageManager: 'pnpm@10.31.0',
  };

  fs.writeFileSync(
    path.join(publishDir, 'package.json'),
    JSON.stringify(publishPackageJson, null, 2)
  );
  log('✓ package.json 创建完成', colors.green);

  // 步骤 8: 创建 pnpm-workspace.yaml
  log('\n→ 创建 pnpm-workspace.yaml', colors.blue);
  const workspaceYaml = `packages:
  - 'packages/*'
`;
  fs.writeFileSync(
    path.join(publishDir, 'pnpm-workspace.yaml'),
    workspaceYaml
  );
  log('✓ pnpm-workspace.yaml 创建完成', colors.green);

  // 步骤 9: 复制 Python 嵌入服务
  log('\n→ 复制 Python 嵌入服务', colors.blue);
  const pythonSource = path.join(rootDir, 'packages', 'embed', 'python');
  const pythonDest = path.join(publishDir, 'packages', 'embed', 'python');

  if (fs.existsSync(pythonSource)) {
    // 解析 .gitignore 规则
    const gitignorePath = path.join(pythonSource, '.gitignore');
    const gitignorePatterns = parseGitignore(gitignorePath);

    // 复制目录并应用 .gitignore 规则
    copyWithGitignore(pythonSource, pythonDest, gitignorePatterns, pythonSource);

    log('✓ Python 嵌入服务复制完成', colors.green);
  } else {
    log('⚠ Python 目录不存在，跳过', colors.yellow);
  }

  // 步骤 10: 复制配置文件
  log('\n→ 复制配置文件', colors.blue);

  // 复制并修改 .npmrc（添加 hoist 配置）
  const npmrcSource = path.join(rootDir, '.npmrc');
  if (fs.existsSync(npmrcSource)) {
    let npmrcContent = fs.readFileSync(npmrcSource, 'utf-8');
    // 添加 hoist 配置以确保 workspace 包正确链接
    if (!npmrcContent.includes('shamefully-hoist')) {
      npmrcContent += '\nshamefully-hoist=true\npublic-hoist-pattern[]=*\n';
    }
    fs.writeFileSync(path.join(publishDir, '.npmrc'), npmrcContent);
    log('  ✓ .npmrc', colors.green);
  }

  // 复制 PM2 配置
  const pm2Config = `module.exports = {
  apps: [
    {
      name: 'power-claw-bot',
      script: './packages/gateway/dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      log_file: './logs/pm2-combined.log',
      merge_logs: true,
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 4000,
      kill_timeout: 5000,
      listen_timeout: 3000,
    },
  ],
};
`;
  fs.writeFileSync(path.join(publishDir, 'ecosystem.config.cjs'), pm2Config);

  log('✓ 配置文件复制完成', colors.green);

  // 步骤 11: 创建部署说明文件
  log('\n→ 创建部署说明', colors.blue);
  const deployReadme = 
`# Power Claw Bot - 生产环境部署包

## 📦 包含内容

- ✅ 已构建的前端（packages/web-ui/dist）
- ✅ 已构建的后端（packages/gateway/dist）
- ✅ 所有本地依赖包的编译代码（packages/*/dist）
- ✅ Python 嵌入服务（packages/embed/python，已过滤缓存和虚拟环境）
- ✅ npm 配置文件（.npmrc，包含镜像源配置）
- ✅ PM2 配置文件（ecosystem.config.cjs）
- ✅ 启动脚本

**注意**:
- 此部署包**不包含源码**（src 目录）和类型声明文件（.d.ts），仅包含编译后的 JavaScript 代码，更安全且体积更小。
- **需要在服务器上安装依赖**: 上传后需运行 \`pnpm install --prod --shamefully-hoist\` 安装生产依赖。

## 🚀 快速部署

### 方法 1: 使用 Node.js 直接运行

\`\`\`bash
# 1. 上传整个 publish 目录到服务器
# 2. 进入目录
cd publish

# 3. 安装生产依赖
pnpm install --prod --shamefully-hoist

# 4. 启动应用
npm start
# 或
node packages/gateway/dist/index.js
\`\`\`

### 方法 2: 使用 PM2（推荐）

\`\`\`bash
# 1. 安装 PM2（如果未安装）
npm install -g pm2

# 2. 上传整个 publish 目录到服务器
# 3. 进入目录
cd publish

# 4. 安装生产依赖
pnpm install --prod

# 5. 启动应用
npm run pm2:start
# 或
pm2 start ecosystem.config.cjs

# 其他命令
npm run pm2:stop      # 停止
npm run pm2:restart   # 重启
npm run pm2:delete    # 删除
npm run pm2:logs      # 查看日志
pm2 monit             # 监控
\`\`\`

## 📋 环境要求

- Node.js >= 18.0.0
- pnpm >= 8.0.0（如果需要修改依赖）
- PM2（可选，推荐用于生产环境）
- Python >= 3.11（用于嵌入服务，需自行安装依赖）

## 🔧 配置

1. **端口配置**: 默认端口 3000，可通过环境变量 \`PORT\` 修改
2. **环境变量**: 在启动前设置所需的环境变量
3. **日志目录**: 日志存储在 \`./logs\` 目录

## 📊 目录结构

\`\`\`
publish/
├── packages/
│   ├── gateway/          # 后端服务
│   │   ├── dist/         # 编译后的代码
│   │   └── package.json
│   ├── web-ui/           # 前端
│   │   ├── dist/         # 构建后的静态文件
│   │   └── package.json
│   ├── embed/            # 嵌入服务
│   │   └── python/       # Python 嵌入服务
│   └── [其他依赖包]/     # 本地依赖包
├── node_modules/         # 所有依赖
├── logs/                 # 日志目录
├── data/                 # 数据目录
├── .npmrc                # npm 配置（镜像源）
├── package.json          # 根配置
├── pnpm-workspace.yaml   # workspace 配置
└── ecosystem.config.cjs  # PM2 配置
\`\`\`

## ⚠️ 注意事项

1. 确保服务器已安装 Node.js 18+ 和 Python 3.11+
2. Python 服务需要单独安装依赖：\`cd packages/embed/python && pip install -r requirements.txt\`
3. 首次运行前确保 3000 端口未被占用
4. 建议使用 PM2 管理进程
5. 定期清理日志文件
6. 如需配置 Nginx，参考项目根目录的 configs/nginx.conf

## 🔍 故障排查

### 端口被占用
\`\`\`bash
# 查看端口占用
netstat -ano | findstr :3000  # Windows
lsof -i :3000                  # Linux/Mac

# 修改端口
PORT=8080 npm start
\`\`\`

### 依赖问题
\`\`\`bash
# 重新安装依赖
rm -rf node_modules
pnpm install --prod
\`\`\`

### 查看日志
\`\`\`bash
# PM2 日志
pm2 logs power-claw-bot

# 直接运行时的日志
# 查看 logs/ 目录下的日志文件
\`\`\`

## 📞 支持

如有问题，请联系开发团队或查看项目文档。
`;

  fs.writeFileSync(path.join(publishDir, 'README.md'), deployReadme);
  log('✓ 部署说明创建完成', colors.green);

  // 完成
  log('\n========================================', colors.bright);
  log('  ✓ 打包完成！', colors.green + colors.bright);
  log('========================================\n', colors.bright);

  log('📦 发布包位置: ' + publishDir, colors.blue);
  log('\n📝 后续步骤:', colors.yellow);
  log('  1. 将 publish 目录上传到服务器');
  log('  2. 在服务器上运行: pnpm install --prod');
  log('  3. 启动应用: npm start 或 npm run pm2:start');
  log('  4. 访问 http://服务器IP:3000\n');

} catch (error) {
  log('\n✗ 打包失败:', colors.red);
  console.error(error);
  process.exit(1);
}
