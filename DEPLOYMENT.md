# Power Claw Bot 部署指南

本文档说明如何将项目打包并部署到生产服务器。

## 📦 打包命令

### 一键打包
```bash
pnpm pack
```

这个命令会：
1. ✅ 构建前端（web-ui）和后端（gateway）
2. ✅ 复制所有本地依赖包（common, ai, embed, env, execute, mcps, prompt, rag, autoCompact）
3. ✅ 安装生产环境依赖
4. ✅ 生成可直接部署的 `publish` 目录
5. ✅ 创建 PM2 配置文件
6. ✅ 生成部署文档

### 打包产物

打包完成后，会在项目根目录生成 `publish` 目录：

```
publish/
├── packages/
│   ├── gateway/              # 后端服务（已构建）
│   │   ├── dist/             # 编译后的 JS 代码（无源码）
│   │   └── package.json
│   ├── web-ui/               # 前端（已构建）
│   │   ├── dist/             # 静态资源（无源码）
│   │   └── package.json
│   ├── common/               # 本地依赖包（仅编译代码）
│   │   ├── dist/             # 编译后的 JS 代码
│   │   └── package.json
│   ├── ai/                   # 其他本地依赖包（同样仅编译代码）
│   ├── embed/
│   ├── env/
│   ├── execute/
│   ├── mcps/
│   ├── prompt/
│   ├── rag/
│   └── autoCompact/
├── node_modules/             # 所有依赖（已安装）
├── logs/                     # 日志目录
├── data/                     # 数据目录
├── package.json              # 生产环境配置
├── pnpm-workspace.yaml       # workspace 配置
├── ecosystem.config.cjs      # PM2 配置
└── README.md                 # 部署说明
```

## 🚀 部署步骤

### 1. 本地打包
```bash
# 在开发机器上执行
pnpm pack
```

### 2. 上传到服务器
```bash
# 方式 1: 使用 scp
scp -r publish/ user@server:/path/to/deploy/

# 方式 2: 使用 rsync（推荐，支持增量同步）
rsync -avz --progress publish/ user@server:/path/to/deploy/

# 方式 3: 压缩后上传（适合网络较慢的情况）
cd publish
tar -czf ../power-claw-bot.tar.gz .
# 上传 power-claw-bot.tar.gz 到服务器
# 在服务器上解压：tar -xzf power-claw-bot.tar.gz
```

### 3. 服务器部署

#### 方式 A: 使用 Node.js 直接运行
```bash
# SSH 登录到服务器
ssh user@server

# 进入部署目录
cd /path/to/deploy/publish

# 启动应用
npm start

# 或直接运行
node packages/gateway/dist/index.js
```

#### 方式 B: 使用 PM2（推荐生产环境）
```bash
# 1. 安装 PM2（如果未安装）
npm install -g pm2

# 2. 进入部署目录
cd /path/to/deploy/publish

# 3. 启动应用
npm run pm2:start
# 或
pm2 start ecosystem.config.cjs

# 4. 设置开机自启（可选）
pm2 startup
pm2 save

# 常用命令
npm run pm2:restart    # 重启
npm run pm2:stop       # 停止
npm run pm2:logs       # 查看日志
pm2 monit              # 监控面板
pm2 list               # 查看所有进程
```

### 4. 配置 Nginx（可选，推荐）

如果要通过域名访问或配置 HTTPS，建议使用 Nginx 反向代理：

```bash
# 1. 复制 nginx 配置
cp /path/to/original/configs/nginx.conf /etc/nginx/sites-available/power-claw-bot

# 2. 修改配置文件
nano /etc/nginx/sites-available/power-claw-bot
# 修改：
#   - server_name: 你的域名
#   - root 路径: /path/to/deploy/publish/packages/web-ui/dist
#   - SSL 证书路径（如果启用 HTTPS）

# 3. 启用站点
ln -s /etc/nginx/sites-available/power-claw-bot /etc/nginx/sites-enabled/

# 4. 测试配置
nginx -t

# 5. 重载 nginx
systemctl reload nginx
```

## 🔧 环境配置

### 环境变量

在启动应用前，可以设置以下环境变量：

```bash
# 设置端口（默认 3000）
export PORT=8080

# 设置 Node 环境
export NODE_ENV=production

# 其他自定义环境变量
export DB_HOST=localhost
export DB_PORT=5432
```

### PM2 环境变量配置

编辑 `ecosystem.config.cjs` 文件：

```javascript
module.exports = {
  apps: [{
    name: 'power-claw-bot',
    script: './packages/gateway/dist/index.js',
    env: {
      NODE_ENV: 'production',
      PORT: 3000,
      // 添加你的环境变量
      DB_HOST: 'localhost',
      DB_PORT: 5432,
    }
  }]
}
```

## 📊 监控和维护

### 查看日志
```bash
# PM2 日志
pm2 logs power-claw-bot
pm2 logs power-claw-bot --lines 100

# 日志文件
tail -f logs/pm2-out.log
tail -f logs/pm2-error.log
```

### 监控资源使用
```bash
# PM2 监控
pm2 monit

# 系统资源
pm2 list
htop
```

### 更新应用
```bash
# 1. 重新打包（开发机器）
pnpm pack

# 2. 上传新版本到服务器
rsync -avz --progress publish/ user@server:/path/to/deploy/

# 3. 重启应用（服务器）
pm2 restart power-claw-bot

# 或使用零停机重载（如果支持）
pm2 reload power-claw-bot
```

### 备份和恢复
```bash
# 备份数据目录
tar -czf backup-$(date +%Y%m%d).tar.gz data/ logs/

# 恢复
tar -xzf backup-20260407.tar.gz
```

## 🔍 故障排查

### 应用无法启动

1. **检查端口占用**
   ```bash
   # Linux/Mac
   lsof -i :3000
   
   # Windows
   netstat -ano | findstr :3000
   ```

2. **检查日志**
   ```bash
   pm2 logs power-claw-bot --err
   cat logs/pm2-error.log
   ```

3. **检查依赖**
   ```bash
   cd /path/to/deploy/publish
   pnpm install --prod
   ```

### 内存占用过高

1. **调整 PM2 内存限制**
   ```javascript
   // ecosystem.config.cjs
   max_memory_restart: '2G'  // 默认 1G
   ```

2. **启用集群模式**
   ```javascript
   // ecosystem.config.cjs
   instances: 2,  // 或 'max'
   exec_mode: 'cluster'
   ```

### WebSocket 连接失败

1. **检查 Nginx 配置**（如果使用了 Nginx）
   ```nginx
   location /ws {
       proxy_pass http://localhost:3000;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
   }
   ```

2. **检查防火墙规则**
   ```bash
   # Ubuntu/Debian
   ufw status
   ufw allow 3000/tcp
   
   # CentOS/RHEL
   firewall-cmd --list-all
   firewall-cmd --add-port=3000/tcp --permanent
   firewall-cmd --reload
   ```

## ⚠️ 注意事项

1. **本地依赖处理**: 打包脚本会自动处理所有 `file:` 协议的本地依赖，确保它们都被正确复制到 publish 目录

2. **依赖完整性**: publish 目录包含完整的 node_modules，可以直接在没有 pnpm 的环境运行

3. **环境要求**:
   - Node.js >= 18.0.0
   - 足够的磁盘空间（建议 10GB+）
   - 足够的内存（建议 2GB+）

4. **安全建议**:
   - 不要提交 publish 目录到 Git
   - 保护敏感环境变量
   - 定期更新依赖
   - 启用 HTTPS

5. **性能优化**:
   - 使用 Nginx 托管静态文件
   - 启用 Gzip 压缩
   - 配置 CDN（可选）
   - 使用 PM2 集群模式

## 📞 获取帮助

- 查看项目文档: `README.md`
- 查看配置示例: `configs/` 目录
- 部署问题: 检查 `publish/README.md`
