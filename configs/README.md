# Power Claw Bot 部署配置

本目录包含了 Power Claw Bot 的各种部署配置文件。

## 📁 文件说明

### 1. PM2 配置 (`pm2.config.cjs`)
使用 PM2 进程管理器运行应用。

**使用方法：**
```bash
# 安装 PM2（如果未安装）
npm install -g pm2

# 构建项目
pnpm build:deploy

# 启动应用
pm2 start configs/pm2.config.cjs

# 其他命令
pm2 restart power-claw-bot  # 重启
pm2 stop power-claw-bot     # 停止
pm2 delete power-claw-bot   # 删除
pm2 logs power-claw-bot     # 查看日志
pm2 monit                   # 监控面板
pm2 status                  # 查看状态
```

**特性：**
- 自动重启
- 日志管理
- 内存限制（1GB）
- 优雅退出

### 2. Nginx 配置 (`nginx.conf`)
反向代理配置，用于生产环境部署。

**使用方法：**
```bash
# 1. 复制配置文件到 nginx 目录
sudo cp configs/nginx.conf /etc/nginx/sites-available/power-claw-bot

# 2. 修改配置文件中的路径和域名
sudo nano /etc/nginx/sites-available/power-claw-bot
# 修改：
#   - server_name: 改为你的域名
#   - root 路径: 改为实际的前端构建目录
#   - SSL 证书路径（如果启用 HTTPS）

# 3. 创建软链接
sudo ln -s /etc/nginx/sites-available/power-claw-bot /etc/nginx/sites-enabled/

# 4. 测试配置
sudo nginx -t

# 5. 重载 nginx
sudo nginx -s reload
```

**特性：**
- 静态文件服务（前端）
- API 反向代理
- WebSocket 支持
- Gzip 压缩
- 静态资源缓存
- 安全头部设置

### 3. Docker 配置

#### Dockerfile (`Dockerfile`)
多阶段构建的 Docker 镜像配置。

**使用方法：**
```bash
# 构建镜像
docker build -f configs/Dockerfile -t power-claw-bot:latest .

# 运行容器
docker run -d \
  -p 3000:3000 \
  --name power-claw-bot \
  -v $(pwd)/logs:/app/logs \
  -v $(pwd)/data:/app/data \
  power-claw-bot:latest

# 查看日志
docker logs -f power-claw-bot

# 停止容器
docker stop power-claw-bot

# 删除容器
docker rm power-claw-bot
```

#### Docker Compose (`docker-compose.yml`)
完整的容器编排配置。

**使用方法：**
```bash
# 启动所有服务
docker-compose -f configs/docker-compose.yml up -d

# 查看日志
docker-compose -f configs/docker-compose.yml logs -f

# 停止服务
docker-compose -f configs/docker-compose.yml down

# 重启服务
docker-compose -f configs/docker-compose.yml restart

# 重新构建并启动
docker-compose -f configs/docker-compose.yml up -d --build
```

**特性：**
- 多阶段构建（减小镜像体积）
- 非 root 用户运行
- 健康检查
- 日志和数据持久化
- 可选的数据库和缓存服务

## 🚀 部署流程推荐

### 开发/测试环境
```bash
# 使用 PM2
pnpm build:deploy
pm2 start configs/pm2.config.cjs
```

### 生产环境（单机）
```bash
# 使用 PM2 + Nginx
pnpm build:deploy
pm2 start configs/pm2.config.cjs
# 配置 nginx（参考上面的说明）
```

### 生产环境（容器化）
```bash
# 使用 Docker Compose
docker-compose -f configs/docker-compose.yml up -d
```

## 📊 监控和维护

### PM2 监控
```bash
pm2 monit              # 实时监控
pm2 status             # 查看状态
pm2 logs               # 查看日志
```

### Docker 监控
```bash
docker stats power-claw-bot           # 资源使用情况
docker logs -f power-claw-bot         # 实时日志
docker inspect power-claw-bot         # 详细信息
```

## 🔒 安全建议

1. **环境变量**：使用 `.env` 文件管理敏感配置
2. **HTTPS**：生产环境启用 SSL/TLS
3. **防火墙**：仅开放必要的端口
4. **日志**：定期清理和归档日志
5. **更新**：及时更新依赖和系统补丁

## 📝 注意事项

1. 修改配置文件中的以下内容：
   - Nginx 中的域名和路径
   - Docker Compose 中的环境变量
   - 端口号（如果默认端口冲突）

2. 确保服务器有足够的资源：
   - 内存：建议 2GB+
   - 磁盘：建议 10GB+
   - CPU：建议 2核+

3. 生产环境建议：
   - 使用 HTTPS
   - 配置日志轮转
   - 设置监控告警
   - 定期备份数据
