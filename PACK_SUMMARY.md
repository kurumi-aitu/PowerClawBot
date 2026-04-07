# 打包功能总结

## ✅ 已完成的功能

### 1. 一键打包命令

```bash
# Windows
pack.bat

# Linux/Mac
./pack.sh

# 或使用 npm
pnpm pack
```

### 2. 打包内容（不含源码）

打包后的 `publish/` 目录包含：

```
publish/
├── packages/
│   ├── gateway/
│   │   ├── dist/          # ✅ 仅编译后的 JS 代码
│   │   ├── node_modules/  # ✅ 包的依赖
│   │   └── package.json   # ✅ 清理后的配置（无构建脚本）
│   ├── web-ui/
│   │   ├── dist/          # ✅ 前端静态资源
│   │   └── package.json
│   └── [11个本地依赖包]/
│       ├── dist/          # ✅ 仅编译代码
│       └── package.json
├── node_modules/          # ✅ 所有生产依赖
├── logs/                  # ✅ 日志目录
├── data/                  # ✅ 数据目录
├── package.json           # ✅ 生产环境配置
├── ecosystem.config.cjs   # ✅ PM2 配置
└── README.md              # ✅ 部署说明
```

**重要特性**：
- ❌ **不包含任何源码**（src 目录）
- ✅ 仅包含编译后的 JavaScript 文件
- ✅ 自动移除所有 devDependencies
- ✅ 自动删除 build/prepare 等构建脚本
- ✅ 更安全、体积更小

### 3. 处理的本地依赖

打包脚本会自动处理以下本地依赖（`file:` 协议）：

1. `@xyxandwxx/common`
2. `@xyxandwxx/ai`
3. `@xyxandwxx/embed`
4. `@xyxandwxx/env`
5. `@xyxandwxx/execute`
6. `@xyxandwxx/mcps`
7. `@xyxandwxx/prompt`
8. `@xyxandwxx/rag`
9. `@xyxandwxx/autoCompact`
10. `@xyxandwxx/node-manager`
11. `@xyxandwxx/python-manager`

每个包都会：
- 复制编译后的 `dist` 目录
- 跳过 `src` 源码目录
- 清理 package.json（移除构建脚本和 devDependencies）
- 创建符号链接到 `node_modules/@xyxandwxx/`

### 4. 打包流程

```
[1/8] 创建目录结构
[2/8] 构建前端和后端
[3/8] 复制后端文件（仅 dist）
[4/8] 复制前端文件（仅 dist）
[5/8] 复制本地依赖包（仅 dist）
[6/8] 创建配置文件
[7/8] 安装生产依赖
[8/8] 创建符号链接
```

## 📊 体积对比

| 项目 | 体积 | 说明 |
|------|------|------|
| 原项目（含源码和 node_modules） | ~1.5GB | 包含所有源码、测试、文档 |
| publish（不含源码） | ~370MB | 仅编译代码和依赖 |
| publish 压缩后 | ~100MB | tar.gz 压缩 |

## 🚀 部署方式

### 方式 1: 直接上传 publish 目录

```bash
# 上传
rsync -avz --progress publish/ user@server:/opt/power-claw-bot/

# 在服务器上启动
cd /opt/power-claw-bot
npm start
```

### 方式 2: 压缩后上传

```bash
# 压缩
cd publish
tar -czf ../publish.tar.gz .

# 上传
scp ../publish.tar.gz user@server:/opt/

# 在服务器上解压并启动
ssh user@server
cd /opt && mkdir power-claw-bot && tar -xzf publish.tar.gz -C power-claw-bot/
cd power-claw-bot && npm start
```

### 方式 3: 使用 PM2

```bash
# 在服务器上
cd /opt/power-claw-bot
npm run pm2:start

# 管理
npm run pm2:restart
npm run pm2:logs
npm run pm2:stop
```

## 🔧 可用命令（服务器上）

打包后的 `package.json` 包含以下命令：

```json
{
  "scripts": {
    "start": "node packages/gateway/dist/index.js",
    "pm2:start": "pm2 start ecosystem.config.cjs",
    "pm2:stop": "pm2 stop power-claw-bot",
    "pm2:restart": "pm2 restart power-claw-bot",
    "pm2:delete": "pm2 delete power-claw-bot",
    "pm2:logs": "pm2 logs power-claw-bot"
  }
}
```

## ⚠️ 注意事项

### 1. 必须先构建

打包前必须先构建项目：

```bash
pnpm build:deploy
```

打包脚本会自动执行构建，但如果单独使用打包脚本需要确保已构建。

### 2. Node.js 版本

服务器需要 Node.js >= 18.0.0，推荐 20.0.0+

### 3. 原生模块

如果项目使用了原生模块（如 bcrypt），打包脚本会自动在目标系统上重新编译。

### 4. 环境变量

在服务器上设置必要的环境变量：

```bash
export PORT=3000
export NODE_ENV=production
```

或创建 `.env` 文件。

## 📝 配置文件

### PM2 配置 (`ecosystem.config.cjs`)

```javascript
{
  name: 'power-claw-bot',
  script: './packages/gateway/dist/index.js',
  instances: 1,
  exec_mode: 'fork',
  max_memory_restart: '1G',
  env: {
    NODE_ENV: 'production',
    PORT: 3000,
  }
}
```

### Nginx 配置

使用 `configs/nginx.conf` 配置 Nginx 反向代理。

## 🐛 故障排查

### 问题：找不到模块

```
Error: Cannot find module '@xyxandwxx/common'
```

**原因**：符号链接创建失败

**解决**：
```bash
cd publish
rm -rf node_modules/@xyxandwxx
mkdir -p node_modules/@xyxandwxx
ln -s ../../packages/* node_modules/@xyxandwxx/
```

### 问题：端口被占用

```bash
# 更改端口
PORT=8080 npm start
```

### 问题：权限不足

```bash
# 确保有执行权限
chmod +x packages/gateway/dist/index.js
```

## 📚 相关文档

- **快速部署**: `QUICK_DEPLOY.md`
- **详细指南**: `DEPLOYMENT.md`
- **配置说明**: `configs/README.md`
- **总体总结**: `README_DEPLOYMENT.md`

## ✅ 优势

1. **安全**：不包含源码，防止代码泄露
2. **精简**：体积减小 70%+
3. **快速**：一键打包，自动处理依赖
4. **可靠**：自动创建符号链接，处理本地依赖
5. **完整**：包含所有必需的配置和说明

## 🎯 最佳实践

1. **定期备份**：部署前备份数据
2. **使用 PM2**：生产环境推荐使用 PM2 管理
3. **配置 Nginx**：使用 Nginx 作为反向代理
4. **监控日志**：定期检查日志文件
5. **环境隔离**：使用 Docker 实现环境隔离
