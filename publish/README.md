# Power Claw Bot - 生产环境部署包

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
- **需要在服务器上安装依赖**: 上传后需运行 `pnpm install --prod --shamefully-hoist` 安装生产依赖。

## 🚀 快速部署

### 方法 1: 使用 Node.js 直接运行

```bash
# 1. 上传整个 publish 目录到服务器
# 2. 进入目录
cd publish

# 3. 安装生产依赖
pnpm install --prod --shamefully-hoist

# 4. 启动应用
npm start
# 或
node packages/gateway/dist/index.js
```

### 方法 2: 使用 PM2（推荐）

```bash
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
```

## 📋 环境要求

- Node.js >= 18.0.0
- pnpm >= 8.0.0（如果需要修改依赖）
- PM2（可选，推荐用于生产环境）
- Python >= 3.11（用于嵌入服务，需自行安装依赖）

## 🔧 配置

1. **端口配置**: 默认端口 3000，可通过环境变量 `PORT` 修改
2. **环境变量**: 在启动前设置所需的环境变量
3. **日志目录**: 日志存储在 `./logs` 目录

## 📊 目录结构

```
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
```

## ⚠️ 注意事项

1. 确保服务器已安装 Node.js 18+ 和 Python 3.11+
2. Python 服务需要单独安装依赖：`cd packages/embed/python && pip install -r requirements.txt`
3. 首次运行前确保 3000 端口未被占用
4. 建议使用 PM2 管理进程
5. 定期清理日志文件
6. 如需配置 Nginx，参考项目根目录的 configs/nginx.conf

## 🔍 故障排查

### 端口被占用
```bash
# 查看端口占用
netstat -ano | findstr :3000  # Windows
lsof -i :3000                  # Linux/Mac

# 修改端口
PORT=8080 npm start
```

### 依赖问题
```bash
# 重新安装依赖
rm -rf node_modules
pnpm install --prod
```

### 查看日志
```bash
# PM2 日志
pm2 logs power-claw-bot

# 直接运行时的日志
# 查看 logs/ 目录下的日志文件
```

## 📞 支持

如有问题，请联系开发团队或查看项目文档。
