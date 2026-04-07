# Power Claw Bot - 部署总结

## 📦 已创建的配置文件

### 1. 部署配置（`configs/` 目录）
- `pm2.config.cjs` - PM2 进程管理配置
- `nginx.conf` - Nginx 反向代理配置
- `Dockerfile` - Docker 镜像构建文件
- `docker-compose.yml` - Docker Compose 编排配置  
- `.dockerignore` - Docker 构建忽略文件
- `README.md` - 配置文件详细说明

### 2. 打包脚本
- `scripts/pack-for-deploy.js` - 自动打包脚本
- `pack.bat` - Windows 一键打包命令
- `pack.sh` - Linux/Mac 一键打包命令

### 3. 文档
- `DEPLOYMENT.md` - 完整部署指南
- `QUICK_DEPLOY.md` - 快速部署指南
- `README_DEPLOYMENT.md` - 本文件（总结）

## 🚀 部署命令汇总

### 方式 1: 一键打包

```bash
# Windows - 批处理
pack.bat

# Windows - PowerShell（推荐）
.\pack.ps1

# Windows - PowerShell 高级选项
.\pack-advanced.ps1           # 正常打包
.\pack-advanced.ps1 -Clean    # 清理后重新打包
.\pack-advanced.ps1 -Compress # 打包并压缩为 zip
.\pack-advanced.ps1 -Help     # 查看帮助

# Linux/Mac  
./pack.sh

# 或使用 npm
pnpm pack
```

生成 `publish/` 目录，包含：
- ✅ 已构建的前后端代码（仅编译后的代码，不含源码）
- ✅ 所有本地依赖包的编译产物（packages/*/dist）
- ✅ 所有依赖的 node_modules
- ✅ PM2 配置文件
- ✅ 部署说明

**安全特性**: 打包后的内容**不包含任何源代码**（src 目录），仅包含编译后的 JavaScript 文件，更安全且体积更小。

**注意**: 由于 workspace 的本地依赖特性，此方式可能需要在服务器上重新运行 `pnpm install` 来正确链接依赖。

### 方式 2: 整项目部署（推荐）

```bash
# 1. 构建
pnpm build:deploy

# 2. 打包整个项目
tar -czf power-claw-bot.tar.gz \
  --exclude='node_modules' \
  --exclude='.git' \
  --exclude='logs' \
  --exclude='test_data' \
  --exclude='publish' \
  .

# 3. 上传到服务器
scp power-claw-bot.tar.gz user@server:/opt/power-claw-bot.tar.gz

# 4. 在服务器上
ssh user@server
cd /opt
tar -xzf power-claw-bot.tar.gz
cd power-claw-bot
pnpm install --prod
pnpm build:deploy

# 5. 启动
pnpm start
# 或使用 PM2
pnpm pm2:start
```

### 方式 3: Docker 部署（最标准）

```bash
# 构建镜像
docker build -f configs/Dockerfile -t power-claw-bot:latest .

# 运行
docker run -d \
  -p 3000:3000 \
  -v $(pwd)/logs:/app/logs \
  -v $(pwd)/data:/app/data \
  --name power-claw-bot \
  power-claw-bot:latest

# 或使用 Docker Compose
docker-compose -f configs/docker-compose.yml up -d
```

## 🎯 本地依赖（file:）处理说明

你的项目使用了以下本地依赖：
```json
{
  "@xyxandwxx/common": "file:../common",
  "@xyxandwxx/ai": "file:../ai",
  "@xyxandwxx/embed": "file:../embed",
  "@xyxandwxx/env": "file:../env",
  "@xyxandwxx/execute": "file:../execute",
  "@xyxandwxx/mcp": "file:../mcps",
  "@xyxandwxx/prompt": "file:../prompt",
  "@xyxandwxx/rag": "file:../rag",
  "@xyxandwxx/autoCompact": "file:../autoCompact",
  "@xyxandwxx/node-manager": "file:../node-manager",
  "@xyxandwxx/python-manager": "file:../python-manager"
}
```

### 这会带来什么影响？

1. **打包脚本会自动处理**：`pack-for-deploy.js` 会复制所有本地依赖包到 publish 目录

2. **需要 workspace 配置**：`pnpm-workspace.yaml` 必须存在，pnpm 才能正确解析这些依赖

3. **推荐方式**：
   - ✅ 使用 Docker（自动处理）
   - ✅ 整项目打包（保持 workspace 结构）
   - ⚠️  单独打包 publish 目录（需确保依赖链接正确）

## 📋 服务器环境要求

### 最小要求
- Node.js >= 18.0.0
- 内存 >= 1GB
- 磁盘空间 >= 5GB

### 推荐配置
- Node.js >= 20.0.0
- pnpm >= 10.0.0
- 内存 >= 2GB
- 磁盘空间 >= 10GB
- PM2 或 Docker

## 🔧 部署后配置

### 1. 环境变量

创建 `.env` 文件或在启动时设置：
```bash
PORT=3000
NODE_ENV=production
```

### 2. PM2 管理

```bash
# 启动
pnpm pm2:start

# 查看状态
pm2 status

# 查看日志
pnpm pm2:logs

# 重启
pnpm pm2:restart

# 停止
pnpm pm2:stop
```

### 3. Nginx 配置（可选）

```bash
# 1. 复制配置
sudo cp configs/nginx.conf /etc/nginx/sites-available/power-claw-bot

# 2. 修改域名和路径
sudo nano /etc/nginx/sites-available/power-claw-bot

# 3. 启用
sudo ln -s /etc/nginx/sites-available/power-claw-bot /etc/nginx/sites-enabled/

# 4. 测试并重载
sudo nginx -t
sudo systemctl reload nginx
```

## ✅ 验证部署

```bash
# 1. 检查服务状态
curl http://localhost:3000

# 2. 检查前端
curl http://localhost:3000/index.html

# 3. PM2 状态
pm2 status

# 4. 查看日志
tail -f logs/pm2-out.log
```

## 🐛 故障排查

### 问题 1: 找不到模块 `@xyxandwxx/xxx`

**原因**: workspace 依赖未正确链接

**解决**:
```bash
# 在项目根目录运行
pnpm install --prod

# 或重新构建
rm -rf node_modules
pnpm install
```

### 问题 2: 端口被占用

```bash
# Linux/Mac
lsof -i :3000
kill -9 <PID>

# 或更改端口
PORT=8080 pnpm start
```

### 问题 3: bcrypt 编译失败

```bash
# 重新编译 bcrypt
pnpm rebuild bcrypt

# 或安装编译工具
# Ubuntu/Debian
sudo apt-get install build-essential

# CentOS/RHEL
sudo yum groupinstall "Development Tools"
```

## 📞 获取帮助

- 查看详细文档: `DEPLOYMENT.md`
- 快速部署: `QUICK_DEPLOY.md`
- 配置说明: `configs/README.md`
- Docker 部署: `configs/Dockerfile` + `configs/docker-compose.yml`

## 🎉 总结

为你创建了完整的部署方案：

1. **✅ 3 种部署方式**：打包脚本、整项目、Docker
2. **✅ 4 个配置文件**：PM2、Nginx、Dockerfile、Docker Compose
3. **✅ 3 份文档**：完整指南、快速指南、总结
4. **✅ 一键命令**：`pack.bat` / `pack.sh` / `pnpm pack`

**推荐使用**：
- 开发/测试：整项目打包 + PM2
- 生产环境：Docker + Nginx
- 快速演示：Docker Compose 一键启动

---

## ⚠️ Windows 常见问题

### 中文乱码
最新版本已修复。如果仍有问题，查看 `WINDOWS_PACK_TROUBLESHOOTING.md`

### 权限错误 (EPERM)
```powershell
# 方法 1: 使用清理脚本
.\clean-publish.ps1
.\pack.ps1

# 方法 2: 以管理员身份运行
# 右键 PowerShell → 以管理员身份运行
.\pack.ps1

# 方法 3: 手动删除 publish 目录后重试
```

**详细解决方案**: 查看 `WINDOWS_PACK_TROUBLESHOOTING.md`

---

## 📚 相关文档

- `POWERSHELL_PACK_GUIDE.md` - PowerShell 脚本详细使用指南
- `WINDOWS_PACK_TROUBLESHOOTING.md` - Windows 打包问题完整排查手册
- `DEPLOYMENT.md` - 完整部署指南
- `QUICK_DEPLOY.md` - 快速部署指南
- `ES_MODULE_MIGRATION_STATUS.md` - ES Module 迁移状态
