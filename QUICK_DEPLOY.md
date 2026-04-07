# Power Claw Bot - 快速部署指南

## 🚀 最简单的打包部署方式

由于项目使用了 pnpm workspace 和本地依赖（`file:` 协议），推荐以下打包部署方式：

### 方案 1: 使用一键打包脚本（推荐）

```bash
# Windows
pack.bat

# Linux/Mac
./pack.sh
```

这会在根目录生成 `publish` 文件夹，包含所有必需的文件和依赖。

将 `publish` 文件夹上传到服务器即可直接运行。

### 方案 2: 直接打包整个项目（最可靠）

```bash
# 1. 构建项目
pnpm build:deploy

# 2. 压缩整个项目（排除 node_modules）
tar -czf power-claw-bot.tar.gz \
  --exclude='node_modules' \
  --exclude='.git' \
  --exclude='dist' \
  --exclude='logs' \
  --exclude='test_data' \
  --exclude='.cache' \
  packages/ \
  package.json \
  pnpm-lock.yaml \
  pnpm-workspace.yaml

# 3. 上传到服务器并解压
# scp power-claw-bot.tar.gz user@server:/path/to/deploy/
# ssh user@server
# cd /path/to/deploy && tar -xzf power-claw-bot.tar.gz

# 4. 在服务器上安装依赖并构建
pnpm install
pnpm build:deploy

# 5. 启动服务
pm2 start configs/pm2.config.cjs
# 或
node packages/gateway/dist/index.js
```

### 方案 3: 使用 Docker（最标准）

```bash
# 构建镜像
docker build -f configs/Dockerfile -t power-claw-bot:latest .

# 运行容器
docker run -d -p 3000:3000 --name power-claw-bot power-claw-bot:latest

# 或使用 docker-compose
docker-compose -f configs/docker-compose.yml up -d
```

## 📦 部署到服务器的步骤

### 准备工作

确保服务器已安装：
- Node.js >= 18.0.0
- pnpm >= 8.0.0
- PM2（可选，推荐）

### 完整部署流程

```bash
# === 在开发机器上 ===

# 1. 打包项目
pnpm pack  # 使用打包脚本

# 或手动打包
tar -czf deploy.tar.gz \
  --exclude='node_modules' \
  --exclude='.git' \
  packages/ package.json pnpm-lock.yaml pnpm-workspace.yaml

# 2. 上传到服务器
rsync -avz --progress publish/ user@server:/opt/power-claw-bot/
# 或
scp -r publish/ user@server:/opt/power-claw-bot/

# === 在服务器上 ===

# 3. 进入目录
cd /opt/power-claw-bot

# 4. 如果使用 publish 目录，直接启动
npm start
# 或使用 PM2
npm run pm2:start

# 5. 如果手动打包的，需要先安装依赖
pnpm install --prod
pnpm build:deploy
node packages/gateway/dist/index.js
```

## 🔧 配置 Nginx（可选）

```bash
# 1. 复制配置文件
sudo cp configs/nginx.conf /etc/nginx/sites-available/power-claw-bot

# 2. 修改配置
sudo nano /etc/nginx/sites-available/power-claw-bot
# 修改：
#   - server_name: 你的域名
#   - root 路径: /opt/power-claw-bot/packages/web-ui/dist

# 3. 启用站点
sudo ln -s /etc/nginx/sites-available/power-claw-bot /etc/nginx/sites-enabled/

# 4. 测试并重载
sudo nginx -t
sudo systemctl reload nginx
```

## 📝 环境变量配置

创建 `.env` 文件或在启动时设置：

```bash
# 端口配置
PORT=3000

# Node 环境
NODE_ENV=production

# 其他配置...
```

## 🎯 验证部署

```bash
# 检查服务状态
pm2 status

# 查看日志
pm2 logs power-claw-bot

# 测试 API
curl http://localhost:3000/api/health
```

## ⚠️ 常见问题

### 1. 本地依赖找不到

**问题**: `Error: Cannot find module '@xyxandwxx/common'`

**解决方案**:
- 确保所有依赖包都已复制到 publish 目录
- 使用完整项目打包方式（方案 2）
- 或使用 Docker 方式部署

### 2. 端口被占用

```bash
# 查找占用端口的进程
lsof -i :3000  # Linux/Mac
netstat -ano | findstr :3000  # Windows

# 杀死进程或更改端口
PORT=8080 npm start
```

### 3. PM2 无法启动

```bash
# 检查 PM2 日志
pm2 logs power-claw-bot --err

# 删除并重新启动
pm2 delete power-claw-bot
pm2 start ecosystem.config.cjs
```

## 📚 相关文档

- 详细部署指南: `DEPLOYMENT.md`
- Docker 部署: `configs/README.md`
- PM2 配置: `configs/pm2.config.cjs`
- Nginx 配置: `configs/nginx.conf`
