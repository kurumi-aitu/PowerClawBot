# Power Claw Bot 项目规范

## 基本规范
- **必须使用中文注释**
- **必须使用中文回复**
- 每次操作完不需要生成说明文档，除非用户要求生成

---

## 项目结构

```
power-claw-bot/
├── background/                 # Go 后端服务
│   ├── ai/                    # AI 模型调用模块
│   ├── common/                # 公共模块（接口、配置、消息类型）
│   │   ├── config/           # 配置结构体定义
│   │   ├── interfaces/       # 核心接口定义
│   │   ├── messages/         # 消息类型定义
│   │   └── serverIds/        # 服务 ID 和容器获取
│   ├── embed/                 # 嵌入向量模块
│   ├── env/                   # 环境变量管理
│   ├── execute/               # 命令执行模块
│   ├── gateway/               # HTTP 网关服务（gin 框架）
│   │   ├── routes/           # 路由处理器
│   │   ├── services/         # 业务服务层
│   │   └── middleware/       # 中间件
│   ├── impls/                 # 接口实现
│   ├── jsonrpc_transport/    # JSON-RPC 传输层
│   ├── logger/                # 日志模块
│   ├── mcps/                  # MCP 工具模块
│   ├── memory/                # 记忆模块
│   ├── node-manager/         # Node.js 进程管理
│   ├── prompt/                # 提示词模块
│   ├── python-manager/       # Python 进程管理
│   ├── rag/                   # RAG 知识检索模块
│   ├── tasks/                 # 任务调度模块
│   ├── AGENTS.md              # 后端模块详细文档
│   └── go.work               # Go workspace 配置
│
├── front/                      # 前端项目（pnpm monorepo）
│   ├── packages/
│   │   ├── api-gateway/      # 共享 API 类型和函数（TypeScript）
│   │   │   ├── src/
│   │   │   │   ├── api/      # API 请求封装
│   │   │   │   ├── types/    # 共享类型定义
│   │   │   │   ├── config/   # WebSocket 配置
│   │   │   │   └── utils/    # 工具函数
│   │   │   └── package.json
│   │   │
│   │   ├── web-ui/           # Web 管理界面（Vue 3 + Element Plus）
│   │   │   ├── src/
│   │   │   │   ├── views/    # 页面组件
│   │   │   │   ├── components/ # 通用组件
│   │   │   │   ├── stores/   # Pinia 状态管理
│   │   │   │   ├── locales/  # 国际化文件
│   │   │   │   ├── router/   # 路由配置
│   │   │   │   └── api/      # API 调用层
│   │   │   └── package.json
│   │   │
│   │   ├── agent-chat/        # Agent Chat UI 组件库（Vue 3 聊天组件）
│   │   │   ├── AGENTS.md     # 模块详细文档
│   │   │   ├── src/
│   │   │   │   ├── index.ts          # 入口（导出组件、Store、类型）
│   │   │   │   ├── components/       # 组件（MessageList, InputArea, AgentAvatar, MessageBubble）
│   │   │   │   └── stores/           # Pinia 状态管理（chat, user）
│   │   │   └── package.json
│   │   │
│   │   └── vibe-coding/      # Vibe Coding 模块（AI 编程助手前端）
│   │       ├── AGENTS.md     # 模块详细文档
│   │       ├── src/
│   │       │   ├── main.tsx          # 入口（URL token 提取 + 持久化）
│   │       │   ├── App.tsx           # 根组件（ChatProvider + MainLayout）
│   │       │   ├── services/         # API 服务层（axios + JWT 拦截器）
│   │       │   ├── context/          # 核心状态管理（WebSocket + 消息 + 会话）
│   │       │   ├── types/            # 本地类型定义
│   │       │   ├── assist/           # Mock 数据
│   │       │   └── commonts/         # 组件（layout / views / common）
│   │       └── package.json
│   │
│   ├── node_modules/
│   └── package.json          # monorepo 根配置
│
├── scripts/                    # 构建和部署脚本
├── publish/                    # 发布配置
└── CLAUDE.md                   # 本文件
```

---

## 技术栈

### 后端（Go）
- **Go 版本**: 1.25.0
- **HTTP 框架**: gin
- **依赖注入**: ore 容器（`github.com/firasdarwish/ore`）
- **WebSocket**: gorilla/websocket
- **数据库**: MongoDB
- **AI 模型**: OpenAI API 兼容（sashabaranov/go-openai）
- **MCP**: Model Context Protocol（modelcontextprotocol/go-sdk）

### 前端 - Web UI（Vue 3）
- **框架**: Vue 3 + TypeScript
- **UI 库**: Element Plus
- **状态管理**: Pinia
- **路由**: Vue Router
- **国际化**: vue-i18n
- **构建工具**: Vite

### 共享包（api-gateway）
- **TypeScript**: 共享类型定义和 API 封装
- **导出路径**:
  - `@xyxandwxx/api-gateway` - 主入口
  - `@xyxandwxx/api-gateway/api` - API 函数
  - `@xyxandwxx/api-gateway/types` - 类型定义
  - `@xyxandwxx/api-gateway/enums` - 枚举类型

---

## 代码风格规范

### Go 后端
```go
// 1. 中文注释：所有注释必须使用中文
// RegisterAgentRoutes 注册智能体相关路由
func RegisterAgentRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
    // ...
}

// 2. 接口定义在 common/interfaces/ 中
// IPowerClawConfig defines the contract for the application configuration.
type IPowerClawConfig interface {
    GetPort() int
    SetPort(port int)
    // ...
}

// 3. 从 ore 容器获取依赖
func getAgentManager() interfaces.IAgentManager {
    return serverids.GetAgentManager()
}

// 4. 路由注册模式
agentRouter := router.Group("/agents")
{
    agentRouter.GET("", func(c *gin.Context) { ... })
    agentRouter.POST("/", func(c *gin.Context) { ... })
}

// 5. 响应格式
c.JSON(http.StatusOK, gin.H{
    "success": true,
    "data":    data,
})
```

### TypeScript 前端
```typescript
// 1. 中文注释
// 加载配置数据
const loadConfig = async () => { ... }

// 2. 接口定义在 api-gateway/src/types/ 中
export interface IAgent {
    name: string;
    describe: string;
    // ...
}

// 3. Web UI 使用 Vue 3 Composition API
<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const loading = ref(false);
</script>

```

---

## 关键约定

> 后端模块详细文档见 `background/AGENTS.md`

### 后端模块引用
- `common` 模块中定义的接口，在其他模块中使用必须从 `ore` 容器中进行获取
- 使用 `serverids.GetXxx()` 方法获取容器中的服务实例

### 前端包引用
- 共享类型定义在 `@xyxandwxx/api-gateway/types` 中
- API 请求封装在 `@xyxandwxx/api-gateway/api` 中
- 国际化使用 `vue-i18n`

### 配置管理
- 后端配置结构体定义在 `background/common/config/` 中
- 配置接口定义在 `background/common/interfaces/power_claw_config.go`
- 前端通过 `configApi.get()` 和 `configApi.save()` 读写配置

### 国际化
- Web UI: `src/locales/zh-CN.ts` 和 `src/locales/en-US.ts`
- 所有用户可见文本必须使用国际化 key

---

## API 路由规范

### 路由前缀
- 智能体: `/api/agents`
- 技能: `/api/skills`
- 工具: `/api/tools`
- 模型: `/api/models`
- 配置: `/api/config`
- 会话: `/api/session`
- 用户: `/api/users`
- RAG: `/api/knowledge`

### 响应格式
```json
{
    "success": true,
    "data": { ... },
    "message": "操作成功"
}
```

### 错误响应
```json
{
    "success": false,
    "error": "错误信息"
}
```

---

## 开发命令

### 后端
```bash
# 启动网关服务
cd background/gateway
go run .

# 或使用编译后的可执行文件
./gateway.exe
```

### 前端
```bash
# 安装依赖
cd front
pnpm install

# 开发模式（同时启动 gateway 和 web-ui）
pnpm dev

# 单独启动
pnpm dev:gateway
pnpm dev:web-ui

# 构建
pnpm build
```

---

## 依赖注入（ore 容器）

### 注册服务
```go
// 在模块的 Register() 函数中注册
func Register() {
    ore.RegisterFunc[interfaces.IKnowledgeManager](
        ore.Singleton,
        func(ctx context.Context) (interfaces.IKnowledgeManager, context.Context) {
            return NewKnowledgeManager(), ctx
        },
    )
}
```

### 获取服务
```go
// 通过 serverIds 包中的辅助函数获取
func getAgentManager() interfaces.IAgentManager {
    return serverids.GetAgentManager()
}
```

---

## 注意事项

1. **中文注释**: 所有代码注释必须使用中文
2. **中文回复**: 与用户交流时必须使用中文
3. **接口优先**: 依赖通过接口定义，使用 ore 容器管理生命周期
4. **类型共享**: 前后端共享的类型定义在 `api-gateway` 包中
5. **国际化**: 所有用户可见文本必须使用国际化 key
6. **错误处理**: 统一使用 `{ success: false, error: "..." }` 格式返回错误

---

## Background 后端服务

> 详细文档见 `background/AGENTS.md`

### 模块概述

`background` 是 Go 后端服务，采用模块化架构设计。核心是基于 `ore` 依赖注入容器管理所有服务，通过 `gateway` 模块提供 HTTP/WebSocket 网关服务。

### 核心模块

| 模块 | 用途 |
|------|------|
| `gateway` | HTTP 网关入口（gin 框架） |
| `common` | 公共模块（接口定义、消息类型、配置结构体） |
| `ai` | AI 模型调用、智能体/技能/工具管理 |
| `execute` | 消息执行引擎（消息中间件、运行器、消息总线） |
| `prompt` | 提示词工作流管理 |
| `memory` | 记忆系统（上下文自动压缩） |
| `rag` | RAG 知识检索模块 |
| `embed` | 文本嵌入向量模块 |
| `mcps` | MCP 工具协议客户端 |
| `tasks` | 定时任务调度 |
| `env` | 环境变量管理 |
| `logger` | 日志实现 |
| `impls` | 接口实现（配置等） |
| `jsonrpc_transport` | JSON-RPC WebSocket 传输层 |

### 启动流程

入口文件：`gateway/main.go`

1. **注册服务** — 按依赖顺序将所有接口实现注入 ore 容器
2. **初始化模块** — 加载工具、智能体、技能、用户、知识库等资源
3. **创建网关服务器** — 初始化 Gin 引擎、WebSocket、中间件
4. **注册路由** — API 路由挂载到 `/api` 前缀
5. **启动服务器** — 监听 HTTP/WebSocket 请求

---

## Vibe Coding 模块

> 详细文档见 `front/packages/vibe-coding/AGENTS.md`

### 模块概述

`@xyxandwxx/vibe-coding` 是基于 React 18 的 AI 编程助手前端，提供对话式编程体验。用户通过自然语言描述需求，AI 智能体自动生成代码，右侧工作区实时预览和编辑。**完全依赖 `background/gateway` 作为后端服务**。

### 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| React | ^18.3.1 | UI 框架 |
| TypeScript | ~5.6.2 | 类型安全 |
| Vite | ^8.0.1 | 构建工具（端口 5174） |
| Tailwind CSS | CDN | 样式（通过 index.html 引入） |
| Monaco Editor | ^4.6.0 | 代码编辑器 |
| lucide-react | ^0.468.0 | 图标库 |
| axios | ^1.7.9 | HTTP 请求 |
| @xyxandwxx/api-gateway | workspace:* | 共享 API 层 |

### 架构

```
MainLayout（左右两栏）
├── ChatPanel（左侧聊天）── ChatContext（WebSocket + 消息管理）── services/（axios 实例）
└── WorkspacePanel（右侧工作区）
    ├── 预览 Tab ── MockPreview（当前为 Mock Todo 演示）
    └── 代码 Tab ── CodeEditor（Monaco，VS Code 风格）
```

### 后端依赖（gateway）

**REST API**: `GET /api/messages/:sessionId`、`GET /api/messages/:sessionId/overview`、`GET /api/users/me`、`POST /api/users/login`、`POST /api/users/refresh`、`DELETE /api/messages/:sessionId/:messageId`

**WebSocket** (`ws://host:port/ws`，JSON-RPC 2.0):
- 请求: `messageChannel/handleAuth`、`messageChannel/fromWebUserMessage`、`messageChannel/startNewSession`、`messageChannel/switchToHistory`、`onWeb/terminateSession`
- 通知（后端→前端）: `onWeb/assistantMessage`（流式）、`onWeb/done`、`onWeb/error`、`onWeb/toolCallBefore`/`Success`/`Failed`、`onWeb/agentDone`、`onWeb/askAgentMessage`、`onWeb/askUserMessage`、`onWeb/updateAgentTokens`

### 共享包依赖

从 `@xyxandwxx/api-gateway` 获取: `HistoryMessage`、`Agent`、`SessionOverview`、`MessageRole`、`RunAgentType`、`DocumentInfo`、`usersApi`、`messagesApi`、`setApiInstance`、`getWebSocketConfig`

从 `@xyxandwxx/transport` 获取: `WebSocketTransport`（JSON-RPC WebSocket 传输层）

### 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `VITE_API_BASE_URL` | `http://localhost:3000/api` | REST API 基础 URL |
| `VITE_WS_BASE_URL` | `ws://localhost:3000/ws` | WebSocket 基础 URL |
| `VITE_PREVIEW_URL` | `#` | 预览窗口打开地址 |

### 开发命令

```bash
# 开发模式（端口 5174）
cd front/packages/vibe-coding && pnpm dev

# 构建
pnpm build
```

### 当前状态

- **已实现**: WebSocket 实时通信、多智能体消息展示、工具调用可视化、会话管理、消息分页、Monaco 编辑器、版本快照、JWT 认证
- **Mock/待实现**: 预览区使用 MockPreview（静态 Todo 应用）、文件上传（UI 已有）、代码实际执行/热预览

---

## Agent Chat 模块

> 详细文档见 `front/packages/agent-chat/AGENTS.md`

### 模块概述

`@xyxandwxx/agent-chat` 是基于 Vue 3 的聊天 UI 组件库，提供多智能体对话界面。支持 WebSocket 实时通信、流式消息展示、工具调用可视化、Turn-based 时间线布局、亮暗主题切换。作为可复用的组件库被上层应用引用。**完全依赖 `background/gateway` 作为后端服务**。

### 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| Vue | ^3.5.30 | UI 框架（Composition API） |
| TypeScript | ~5.9.3 | 类型安全 |
| Vite | ^8.0.1 | 构建工具 |
| Pinia | ^2.3.0 | 状态管理 |
| Element Plus | ^2.10.3 | UI 组件库 |
| @lucide/vue | ^1.17.0 | 图标库 |
| markdown-it | ^14.1.0 | Markdown 渲染 |
| @xyxandwxx/api-gateway | workspace:* | 共享 API 层 |
| @xyxandwxx/transport | workspace:* | WebSocket 传输层 |

### 架构

```
组件层
├── MessageList（主组件）── Turn-based 时间线 + 工具卡片 + 主题切换
├── InputArea（输入区）── @ 智能体选择 + # 知识库引用 + 文件上传
├── AgentAvatar（头像）── 文字/图片头像 + 群组样式
└── MessageBubble（备用）── 单条气泡

状态层
├── useChatStore ── WebSocket 连接 + 消息管理 + 会话生命周期
└── useUserStore ── JWT 认证 + Token 持久化
```

### 导出

- **组件**: `MessageList`, `InputArea`, `AgentAvatar`, `MessageBubble`
- **Store**: `useChatStore`, `useUserStore`
- **类型**: `Agent`, `HistoryMessage`, `SessionOverview`, `MessageRole`, `DocumentInfo` 等

### 开发命令

```bash
# 构建
cd front/packages/agent-chat && pnpm build

# 开发模式（监听文件变化）
pnpm dev
```
