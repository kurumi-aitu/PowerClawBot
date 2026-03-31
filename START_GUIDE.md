# Power Claw Bot - 启动指南

## 项目结构

```
power-claw-bot/
├── packages/
│   ├── gateway/        # 后端 API 服务
│   ├── web-ui/         # 前端 Web 界面
│   ├── cli/            # CLI 命令行工具
│   ├── common/         # 通用库
│   └── ...
```

## 前置要求

- Node.js >= 18
- pnpm >= 8

## 安装依赖

在项目根目录执行：

```bash
# 安装所有包的依赖
pnpm install
```

或者分别在各个包中安装：

```bash
# 安装 gateway 依赖
cd packages/gateway
pnpm install

# 安装 web-ui 依赖
cd packages/web-ui
pnpm install
```

## 启动步骤

### 1. 启动后端 Gateway 服务

```bash
cd packages/gateway
pnpm dev
```

服务将启动在 `http://localhost:3000`

API 端点：
- Health Check: `GET /api/health`
- 智能体: `/api/agents`
- 工具: `/api/tools`
- 技能: `/api/skills`
- 配置: `/api/config`
- 模型: `/api/models`
- 日志 SSE: `/api/logs/sse`
- WebSocket: `ws://localhost:3000/ws`

### 2. 启动前端 Web-UI 开发服务器

在新的终端窗口中：

```bash
cd packages/web-ui
pnpm dev
```

开发服务器将启动在 `http://localhost:5173`

### 3. 访问应用

打开浏览器访问：`http://localhost:5173`

## 功能说明

### 已实现功能

#### 后端 (Gateway)
- ✅ HTTP REST API 服务器
- ✅ WebSocket 对话通道
- ✅ SSE 日志实时推送
- ✅ 智能体管理 API
- ✅ 工具管理 API
- ✅ 技能管理 API
- ✅ 配置管理 API
- ✅ 模型配置 API
- ✅ CORS 跨域支持
- ✅ 文件上传支持 (Multer)

#### 前端 (Web-UI)
- ✅ Vue 3 + TypeScript + Vite
- ✅ Element Plus UI 组件库
- ✅ Vue Router 路由管理
- ✅ Pinia 状态管理
- ✅ 主题切换 (深色/浅色)
- ✅ 国际化支持 (中文/英文)
- ✅ 聊天界面 (WebSocket)
- ✅ 智能体管理页面
- ✅ 技能管理页面
- ✅ 工具管理页面
- ✅ 模型配置页面
- ✅ 日志管理页面 (SSE)
- ✅ 设置页面
- ✅ 仪表板页面

### 待完善功能

#### 后端
- ⏳ 智能体的持久化创建/更新/删除
- ⏳ 技能的持久化创建/更新/删除
- ⏳ 工具测试执行的完整实现
- ⏳ 知识库管理 API
- ⏳ 任务管理 API

#### 前端
- ⏳ 创建/编辑智能体对话框
- ⏳ 创建/编辑技能对话框
- ⏳ Markdown 编辑器组件
- ⏳ 代码编辑器组件 (Monaco Editor)
- ⏳ 工具测试对话框
- ⏳ 知识库管理页面
- ⏳ 任务管理页面
- ⏳ 更详细的统计图表

## 测试验证

### 测试后端 API

```bash
# 健康检查
curl http://localhost:3000/api/health

# 获取智能体列表
curl http://localhost:3000/api/agents

# 获取工具列表
curl http://localhost:3000/api/tools

# 获取技能列表
curl http://localhost:3000/api/skills

# 获取模型列表
curl http://localhost:3000/api/models
```

### 测试 SSE 日志推送

```bash
curl -N http://localhost:3000/api/logs/sse
```

### 测试 WebSocket

可以使用浏览器开发者工具或 WebSocket 客户端连接到：
`ws://localhost:3000/ws`

发送消息格式：
```json
{
  "type": "user_message",
  "content": "Hello",
  "agentName": "main",
  "documents": []
}
```

## 目录结构

### Gateway (后端)
```
packages/gateway/
├── src/
│   ├── channels/
│   │   └── WebSocketMessageChannel.ts   # WebSocket 通道实现
│   ├── routes/
│   │   ├── agents.ts                    # 智能体 API
│   │   ├── tools.ts                     # 工具 API
│   │   ├── skills.ts                    # 技能 API
│   │   ├── config.ts                    # 配置 API
│   │   ├── models.ts                    # 模型 API
│   │   ├── logs.ts                      # 日志 API
│   │   └── index.ts                     # 路由汇总
│   ├── services/
│   │   └── LoggerService.ts             # 日志服务
│   ├── server.ts                        # HTTP 服务器
│   └── index.ts                         # 入口文件
└── package.json
```

### Web-UI (前端)
```
packages/web-ui/
├── src/
│   ├── api/                   # API 请求封装
│   ├── components/            # 通用组件
│   ├── layouts/               # 布局组件
│   │   └── MainLayout.vue    # 主布局
│   ├── locales/               # 国际化
│   │   ├── zh-CN.ts          # 中文
│   │   └── en-US.ts          # 英文
│   ├── router/                # 路由配置
│   │   └── index.ts
│   ├── stores/                # 状态管理
│   │   ├── chat.ts           # 聊天状态
│   │   └── theme.ts          # 主题状态
│   ├── views/                 # 页面视图
│   │   ├── Chat/             # 聊天页面
│   │   ├── Agents/           # 智能体管理
│   │   ├── Skills/           # 技能管理
│   │   ├── Tools/            # 工具管理
│   │   ├── Models/           # 模型配置
│   │   ├── Logs/             # 日志管理
│   │   ├── Settings/         # 设置
│   │   └── Dashboard/        # 仪表板
│   ├── App.vue
│   └── main.ts
├── .env                       # 环境变量
└── package.json
```

## 常见问题

### 1. 端口已被占用

如果 3000 或 5173 端口已被占用，可以修改：

- Gateway: 修改 `packages/gateway/src/index.ts` 中的端口号
- Web-UI: 修改 `packages/web-ui/vite.config.ts` 中的 `server.port`

### 2. 依赖安装失败

尝试清除缓存后重新安装：

```bash
pnpm store prune
rm -rf node_modules
pnpm install
```

### 3. TypeScript 编译错误

确保所有必需的类型定义包都已安装：

```bash
pnpm add -D @types/node @types/express @types/ws
```

## 开发建议

1. **后端开发**：修改代码后，`pnpm dev` 会自动重新加载
2. **前端开发**：Vite 支持热更新，修改后浏览器自动刷新
3. **调试**：使用浏览器开发者工具的 Network 标签查看 API 请求
4. **日志**：Gateway 的日志会输出到控制台和日志文件

## 下一步

1. 完善智能体、技能的 CRUD 操作
2. 实现 Markdown 和代码编辑器
3. 添加用户认证和权限管理
4. 优化 UI/UX 设计
5. 添加单元测试和集成测试
6. 部署到生产环境

## 技术栈

### 后端
- Express - HTTP 服务器框架
- ws - WebSocket 库
- TypeScript - 类型安全
- Autofac - 依赖注入

### 前端
- Vue 3 - 渐进式 JavaScript 框架
- TypeScript - 类型安全
- Element Plus - UI 组件库
- Vue Router - 路由管理
- Pinia - 状态管理
- Axios - HTTP 客户端
- Vue I18n - 国际化
- Markdown-it - Markdown 渲染
- Vite - 构建工具

## 联系方式

如有问题或建议，请提交 Issue 或 Pull Request。
