# Power Claw Bot (Go)

基于 Go 语言的 Power Claw Bot 架构，采用 Go Workspace 多模块设计。

## 项目结构

```
power-claw-bot_go/
├── gateway/          # 网关服务 (HTTP/WebSocket 入口)
├── common/           # 公共接口定义和数据结构
├── impls/            # 配置管理实现
├── logger/           # 日志实现
├── ai/               # AI 模型集成
├── embed/            # 嵌入向量服务
├── execute/          # 消息执行引擎
├── mcps/             # MCP 工具服务
├── memory/           # 记忆管理
├── node-manager/     # Node.js 进程管理
├── prompt/           # 提示词工作流
├── python-manager/   # Python 进程管理
├── rag/              # RAG 检索增强
├── scripts/          # 脚本目录
│   ├── windows/      # Windows平台脚本 (PowerShell)
│   ├── linux/        # Linux平台脚本 (Bash)
│   └── mac/          # macOS平台脚本 (Bash)
├── docs/             # 文档目录
├── go.work           # Go Workspace 配置
└── CLAUDE.md         # Claude Code 配置
```

## 环境要求

- Go 1.22+
- Node.js 18+ (用于 MCP 工具)
- Python 3.10+ (用于 Python 工具)

## 快速开始

### 1. 克隆项目

```bash
git clone <repository-url>
cd power-claw-bot_go
```

### 2. 安装依赖

```powershell
# Windows PowerShell
.\scripts\windows\install.ps1 install

# Linux/Mac
./scripts/linux/install.sh install   # Linux
./scripts/mac/install.sh install     # macOS

# 或手动执行
go work sync
cd gateway && go mod tidy
cd ../common && go mod tidy
cd ../logger && go mod tidy
```

### 3. 构建项目

```powershell
# Windows - 构建所有模块
.\scripts\windows\install.ps1 build

# Linux/Mac - 构建所有模块
./scripts/linux/install.sh build   # Linux
./scripts/mac/install.sh build     # macOS

# 或单独构建 gateway
cd gateway
go build -o gateway.exe .   # Windows
go build -o gateway .       # Linux/Mac
```

### 4. 运行服务

```bash
# 直接运行
go run ./gateway/

# 或运行编译后的可执行文件
./gateway.exe
```

服务默认监听配置:
- HTTP: `http://localhost:3000`
- WebSocket: `ws://localhost:3000/ws`

## 配置说明

配置文件位于 `{rootDir}/config.json`，主要配置项:

```json
{
  "rootDir": ".",
  "host": "0.0.0.0",
  "port": 3000
}
```

环境变量:
- `JWT_SECRET` - JWT 签名密钥 (生产环境必须设置)

## API 接口

### 用户认证
- `POST /api/users/register` - 用户注册
- `POST /api/users/login` - 用户登录
- `POST /api/users/tenant-login` - 租户登录
- `POST /api/users/refresh` - 刷新令牌
- `POST /api/users/logout` - 退出登录

### 智能体管理
- `GET /api/agents` - 获取智能体列表
- `POST /api/agents` - 创建智能体
- `PUT /api/agents/:name` - 更新智能体
- `DELETE /api/agents/:name` - 删除智能体

### 智能体组
- `GET /api/agents/groups/list` - 获取组列表
- `POST /api/agents/groups/create` - 创建组
- `GET /api/agents/groups/:name/export` - 导出组
- `POST /api/agents/groups/import` - 导入组

### 其他接口
- `GET /api/tools` - 工具管理
- `GET /api/skills` - 技能管理
- `GET /api/models` - 模型管理
- `GET /api/knowledge` - 知识库管理
- `GET /api/mcps` - MCP 服务管理
- `GET /api/session/history` - 会话历史
- `GET /api/workspace/browse` - 工作目录浏览
- `GET /api/health` - 健康检查

## WebSocket 连接

```javascript
const ws = new WebSocket('ws://localhost:3000/ws?token=YOUR_JWT_TOKEN');

// 认证
ws.send(JSON.stringify({
  method: 'messageChannel/handleAuth',
  params: ['YOUR_ACCESS_TOKEN'],
  id: '1'
}));

// 发送消息
ws.send(JSON.stringify({
  method: 'messageChannel/fromWebUserMessage',
  params: ['你好', 'main'],
  id: '2'
}));
```

## 默认账户

首次运行会自动创建管理员账户:
- 用户名: `admin`
- 密码: `123456`

**请在生产环境中立即修改默认密码!**

## 打包部署

### 交叉编译

```bash
# Linux
GOOS=linux GOARCH=amd64 go build -o gateway-linux ./gateway/

# Windows
GOOS=windows GOARCH=amd64 go build -o gateway.exe ./gateway/

# macOS
GOOS=darwin GOARCH=arm64 go build -o gateway-mac ./gateway/
```

### Docker 部署

```dockerfile
FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY . .
RUN go build -o gateway ./gateway/

FROM alpine:latest
WORKDIR /app
COPY --from=builder /app/gateway .
EXPOSE 3000
CMD ["./gateway"]
```

```bash
docker build -t power-claw-bot .
docker run -p 3000:3000 power-claw-bot
```

## 脚本工具

项目提供了跨平台的脚本工具，详见 [scripts/README.md](./scripts/README.md)

### 依赖管理
```bash
# Windows
.\scripts\windows\install.ps1 [install|tidy|update|build|test]

# Linux
./scripts/linux/install.sh [install|tidy|update|build|test]

# macOS
./scripts/mac/install.sh [install|tidy|update|build|test]
```

### CORS测试
```bash
# Windows
.\scripts\windows\test-cors.ps1

# Linux
./scripts/linux/test-cors.sh

# macOS
./scripts/mac/test-cors.sh
```

### Electron缓存清理（针对Electron前端）
如果你的前端是Electron应用，遇到CORS错误时：

```bash
# Windows - 清理Electron缓存
.\scripts\windows\clear-electron-cache.ps1

# 或双击运行
scripts\windows\clear-electron-cache.bat
```

**注意：** Electron会缓存HTTP响应。即使后端CORS配置正确，Electron可能仍使用旧的失败缓存。清理缓存可以解决90%的Electron CORS问题。

详见：[Electron CORS故障排查指南](./docs/TROUBLESHOOTING_CORS.md)

## 文档

详细文档请参阅 [docs/](./docs/) 目录：
- [项目文档索引](./docs/INDEX.md)
- [Claude Code配置](./docs/CLAUDE.md)
- [Ore框架文档](./docs/ORE_FRAMEWORK.md)
- [产品需求文档](./docs/PRD.md)
- [迁移指南](./docs/MIGRATION.md)

## 开发指南

### 添加新模块

1. 创建模块目录和 `go.mod`
2. 在 `go.work` 中添加模块路径
3. 在 `gateway/inject.go` 中注册服务

### 代码规范

- 使用中文注释
- 接口定义在 `common/interfaces` 包
- 实现通过 `ore` 依赖注入容器获取
- 详见 [docs/CLAUDE.md](./docs/CLAUDE.md)

## 相关项目

- TypeScript 版本: `power-claw-bot`
- 依赖注入框架: [ore](https://github.com/firasdarwish/ore)

## 许可证

[MIT License](LICENSE)
