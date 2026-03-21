# Node Manager

基于 nvm 的 Node.js 版本管理工具，支持多版本 Node.js 的安装、管理和使用。

## 功能特性

- ✅ 根据 rootDir 目录创建 .nvm 文件夹并初始化
- ✅ 列出所有可用的 Node.js 版本
- ✅ 获取已安装的 Node.js 版本列表
- ✅ 安装指定版本的 Node.js 到 .nvm/node/${version} 目录
- ✅ 获取指定版本 Node.js 的安装路径
- ✅ 删除所有已安装的 Node.js 版本
- ✅ 删除指定版本的 Node.js
- ✅ 默认安装最新的 LTS 版本
- ✅ 使用指定版本执行 JS 文件

## 安装

```bash
npm install @xyxandwxx/node-manager
```

## 使用方法

### 基本用法

```typescript
import NodeManager from '@xyxandwxx/node-manager';

// 创建管理器实例
const manager = new NodeManager(); // 默认使用当前工作目录
// 或指定根目录
const manager = new NodeManager('/path/to/root');

// 初始化 .nvm 目录
await manager.initialize();
```

### 列出所有可用的 Node.js 版本

```typescript
const versions = await manager.listAllVersions();
console.log(`Available versions: ${versions.length}`);
console.log(`Latest: ${versions[0].version}`);
console.log(`Latest LTS: ${versions.find(v => v.lts)?.version}`);
```

### 获取已安装的版本

```typescript
const installed = await manager.getInstalledVersions();
console.log(`Installed versions: ${installed.join(', ')}`);
```

### 安装指定版本

```typescript
// 带进度回调
const installPath = await manager.installVersion('v20.10.0', (progress) => {
  console.log(`Download progress: ${(progress * 100).toFixed(1)}%`);
});

console.log(`Installed at: ${installPath}`);
```

### 安装最新 LTS 版本

```typescript
const ltsPath = await manager.installLatestLTS((progress) => {
  console.log(`Installing LTS: ${(progress * 100).toFixed(1)}%`);
});
```

### 获取版本路径

```typescript
const versionPath = manager.getVersionPath('v20.10.0');
console.log(`Node.js v20.10.0 path: ${versionPath}`);
```

### 删除指定版本

```typescript
await manager.deleteVersion('v20.10.0');
console.log('Version deleted successfully');
```

### 删除所有版本

```typescript
await manager.deleteAllVersions();
console.log('All versions deleted');
```

### 使用指定版本执行 JS 文件

```typescript
const output = await manager.executeWithVersion('v20.10.0', './script.js', ['arg1', 'arg2']);
console.log('Script output:', output);
```

## API 文档

### NodeManager

#### 构造函数

```typescript
constructor(rootDir?: string)
```

- `rootDir`: 根目录路径，默认为当前工作目录

#### 方法

##### `initialize(): Promise<void>`

初始化 .nvm 目录结构

##### `listAllVersions(): Promise<NodeVersion[]>`

获取所有可用的 Node.js 版本

返回值:
```typescript
interface NodeVersion {
  version: string;
  lts: boolean;
  date: string;
  files: string[];
}
```

##### `getInstalledVersions(): Promise<string[]>`

获取已安装的 Node.js 版本列表

##### `installVersion(version: string, onProgress?: (progress: number) => void): Promise<string>`

安装指定版本的 Node.js

参数:
- `version`: 版本号（如 'v20.10.0' 或 '20.10.0'）
- `onProgress`: 下载进度回调（0-1）

返回值: 安装路径

##### `installLatestLTS(onProgress?: (progress: number) => void): Promise<string>`

安装最新的 LTS 版本

参数:
- `onProgress`: 下载进度回调（0-1）

返回值: 安装路径

##### `getVersionPath(version: string): string`

获取指定版本的安装路径

##### `deleteVersion(version: string): Promise<void>`

删除指定版本

##### `deleteAllVersions(): Promise<void>`

删除所有已安装的版本

##### `executeWithVersion(version: string, scriptPath: string, args?: string[]): Promise<string>`

使用指定版本执行 JS 文件

参数:
- `version`: Node.js 版本
- `scriptPath`: 脚本文件路径
- `args`: 命令行参数数组

返回值: 脚本输出

##### `getConfig(): NVMConfig`

获取配置信息

返回值:
```typescript
interface NVMConfig {
  rootDir: string;
  nvmDir: string;
  nodeDir: string;
}
```

## 目录结构

```
rootDir/
└── .nvm/
    ├── node/
    │   ├── v20.10.0/
    │   ├── v18.19.0/
    │   └── ...
    └── temp/          # 临时下载目录
```

## 平台支持

- Windows (win32)
- macOS (darwin)
- Linux

## 架构支持

- x64
- arm64
- armv7l

## 注意事项

1. 首次使用会自动创建 .nvm 目录
2. 下载大文件时建议使用进度回调
3. Windows 系统使用 .zip 格式，其他系统使用 .tar.gz 格式
4. 执行脚本前确保目标版本已安装
5. 删除操作不可逆，请谨慎使用

## 示例

运行演示脚本:

```bash
npm run dev
```

或使用 tsx:

```bash
npx tsx src/demo.ts
```

## 许可证

ISC