# Python Version Manager

基于 uv 的 Python 版本管理工具，支持 Windows、macOS 和 Linux 系统。

## 功能特性

- ✅ 自动下载和安装 uv 到 `.uv` 目录
- ✅ 列出所有可用的 Python 版本
- ✅ 查看已安装的 Python 版本
- ✅ 安装指定版本的 Python
- ✅ 安装最新的 LTS 版本
- ✅ 获取指定版本的 Python 路径
- ✅ 删除指定版本的 Python
- ✅ 删除所有已安装的 Python 版本
- ✅ 使用指定版本执行 Python 脚本

## 安装

```bash
pnpm install
pnpm build
```

## 使用方法

### 列出所有可用的 Python 版本

```bash
py-mgr list
```

### 列出已安装的 Python 版本

```bash
py-mgr list-installed
```

### 安装指定版本的 Python

```bash
py-mgr install 3.11.0
```

### 安装最新的 LTS 版本

```bash
py-mgr install-lts
```

### 获取指定版本的 Python 路径

```bash
py-mgr path 3.11.0
```

### 删除指定版本的 Python

```bash
py-mgr remove 3.11.0
```

### 删除所有已安装的 Python 版本

```bash
py-mgr remove-all
```

### 使用指定版本执行 Python 脚本

```bash
py-mgr run 3.11.0 script.py
```

## 自定义下载源

### 使用 GitHub 官方源（默认）

```typescript
import { PythonVersionManager } from 'python-manager';

const manager = new PythonVersionManager('./my-project');
```

### 使用 Gitee 镜像源

```typescript
import { PythonVersionManager } from 'python-manager';

const manager = new PythonVersionManager('./my-project', 'https://gitee.com/astral-sh/uv');
```

### 使用自定义源

```typescript
import { PythonVersionManager } from 'python-manager';

const manager = new PythonVersionManager('./my-project', 'https://your-mirror.com/uv');
```

**注意**：当使用 Gitee 或其他镜像源时，请确保该源提供了与 GitHub 相同的文件结构和 API 格式。

## 开发

```bash
# 开发模式运行
pnpm dev

# 构建
pnpm build
```

## 项目结构

```
python-manager/
├── src/
│   ├── types.ts           # 类型定义
│   ├── config.ts          # 配置管理
│   ├── uv-manager.ts      # uv 管理器
│   ├── python-manager.ts  # Python 版本管理器
│   ├── index.ts           # 主入口
│   └── cli.ts             # 命令行接口
├── dist/                  # 编译输出目录
└── package.json
```

## 技术栈

- TypeScript
- Node.js
- uv (Python 包管理器)
- Commander.js (CLI 框架)