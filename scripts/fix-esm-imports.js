// 修复 ES Module 导入路径，添加 .js 扩展名
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rootDir = path.resolve(__dirname, '..');
const packagesDir = path.join(rootDir, 'packages');

// 需要处理的包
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
  'python-manager'
];

// 递归获取所有 .ts 文件
function getAllTsFiles(dir) {
  const files = [];

  function traverse(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        // 跳过 node_modules 和 dist
        if (entry.name !== 'node_modules' && entry.name !== 'dist') {
          traverse(fullPath);
        }
      } else if (entry.isFile() && entry.name.endsWith('.ts')) {
        files.push(fullPath);
      }
    }
  }

  traverse(dir);
  return files;
}

// 修复单个文件的导入路径
function fixImportsInFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  let modified = false;

  // 匹配 import 语句：import ... from './xxx' 或 '@/xxx'
  // 但不匹配已经有 .js 的、npm 包的、或仅路径别名的
  const importRegex = /^(import\s+(?:[\w{},\s*]+\s+from\s+)?['"])(\.\/[^'"]+|@\/[^'"]+)(['"])/gm;

  content = content.replace(importRegex, (match, prefix, importPath, suffix) => {
    // 跳过已经有扩展名的
    if (importPath.match(/\.(js|json|css|scss)$/)) {
      return match;
    }

    // 跳过 npm 包（不以 ./ 或 @/ 开头的视为已处理）
    if (!importPath.startsWith('./') && !importPath.startsWith('@/')) {
      return match;
    }

    // 添加 .js 扩展名
    modified = true;
    return `${prefix}${importPath}.js${suffix}`;
  });

  // 匹配 export ... from 语句
  const exportRegex = /^(export\s+(?:\*|{[^}]+})\s+from\s+['"])(\.\/[^'"]+|@\/[^'"]+)(['"])/gm;

  content = content.replace(exportRegex, (match, prefix, importPath, suffix) => {
    // 跳过已经有扩展名的
    if (importPath.match(/\.(js|json|css|scss)$/)) {
      return match;
    }

    // 跳过 npm 包
    if (!importPath.startsWith('./') && !importPath.startsWith('@/')) {
      return match;
    }

    // 添加 .js 扩展名
    modified = true;
    return `${prefix}${importPath}.js${suffix}`;
  });

  if (modified) {
    fs.writeFileSync(filePath, content, 'utf8');
    return true;
  }

  return false;
}

// 主函数
function main() {
  console.log('开始修复 ES Module 导入路径...\n');

  let totalFiles = 0;
  let modifiedFiles = 0;

  for (const pkg of packages) {
    const pkgDir = path.join(packagesDir, pkg);

    if (!fs.existsSync(pkgDir)) {
      console.log(`⚠️  跳过不存在的包: ${pkg}`);
      continue;
    }

    const srcDir = path.join(pkgDir, 'src');

    if (!fs.existsSync(srcDir)) {
      console.log(`⚠️  跳过没有 src 目录的包: ${pkg}`);
      continue;
    }

    console.log(`\n📦 处理包: ${pkg}`);

    const tsFiles = getAllTsFiles(srcDir);
    totalFiles += tsFiles.length;

    let pkgModifiedCount = 0;

    for (const file of tsFiles) {
      const relativePath = path.relative(pkgDir, file);

      if (fixImportsInFile(file)) {
        pkgModifiedCount++;
        console.log(`  ✓ ${relativePath}`);
      }
    }

    modifiedFiles += pkgModifiedCount;

    if (pkgModifiedCount === 0) {
      console.log(`  ✓ 已是正确格式，无需修改`);
    } else {
      console.log(`  修改了 ${pkgModifiedCount}/${tsFiles.length} 个文件`);
    }
  }

  console.log('\n' + '='.repeat(50));
  console.log(`✅ 完成！共检查 ${totalFiles} 个文件，修改了 ${modifiedFiles} 个文件`);
}

main();
