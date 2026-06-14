# API Gateway 使用文档

`@xyxandwxx/api-gateway` 是前后端共享的 TypeScript 包，定义 API 请求封装、类型定义和枚举。为 `agent-chat`、`web-ui`、`vibe-coding`、`coding-agent` 等前端模块提供统一的后端接口访问层。

## 安装

```bash
npm install @xyxandwxx/api-gateway
```

## 快速开始

```typescript
import { setApiInstance, createStandardInstance } from '@xyxandwxx/api-gateway/client'
import { usersApi, agentsApi, messagesApi } from '@xyxandwxx/api-gateway/api'
import { MessageRole, RunAgentType } from '@xyxandwxx/api-gateway/enums'
import type { User, Agent, HistoryMessage } from '@xyxandwxx/api-gateway'

// 方式一：使用 createStandardInstance 自动创建带拦截器的实例
const instance = await createStandardInstance('http://localhost:3000/api', {
  getToken: () => localStorage.getItem('access_token'),
  onUnauthorized: () => { window.location.href = '/login' }
})
setApiInstance(instance)

// 方式二：由 agent-chat 的 initAgentChatConfig 自动注入（推荐）
// 无需手动调用 setApiInstance

// 使用 API
const user = await usersApi.login({ username: 'admin', password: '123456' })
const agents = await agentsApi.getAll()
```

---

## 子路径导出

包通过多个子路径导出，按需引用：

| 子路径 | 说明 | 示例 |
|--------|------|------|
| `@xyxandwxx/api-gateway` | 主入口（类型 + 工具函数） | `import type { Agent } from '@xyxandwxx/api-gateway'` |
| `@xyxandwxx/api-gateway/api` | API 模块 | `import { usersApi } from '@xyxandwxx/api-gateway/api'` |
| `@xyxandwxx/api-gateway/client` | HTTP 客户端 | `import { setApiInstance } from '@xyxandwxx/api-gateway/client'` |
| `@xyxandwxx/api-gateway/types` | 类型定义 | `import type { User } from '@xyxandwxx/api-gateway/types'` |
| `@xyxandwxx/api-gateway/enums` | 枚举类型 | `import { MessageRole } from '@xyxandwxx/api-gateway/enums'` |
| `@xyxandwxx/api-gateway/utils` | 通知工具 | `import { setNotifyHandler } from '@xyxandwxx/api-gateway/utils'` |
| `@xyxandwxx/api-gateway/config` | WebSocket 配置 | `import { setWebSocketConfig } from '@xyxandwxx/api-gateway/config'` |

---

## Client（HTTP 客户端）

```typescript
import { setApiInstance, getApiInstance, createStandardInstance, type ApiResponse } from '@xyxandwxx/api-gateway/client'
```

### setApiInstance

设置全局 axios 实例，所有 API 模块共用此实例。

```typescript
setApiInstance(axiosInstance)
```

### getApiInstance

获取当前全局 axios 实例。未设置时抛出错误。

```typescript
const api = getApiInstance()
```

### createStandardInstance

创建带标准拦截器的 axios 实例（自动附加 Token、处理 401）。

```typescript
const instance = await createStandardInstance('http://localhost:3000/api', {
  getToken: () => localStorage.getItem('access_token'),
  onUnauthorized: () => { /* 跳转登录 */ }
})
setApiInstance(instance)
```

### ApiResponse

统一响应类型。

```typescript
interface ApiResponse<T = any> {
  success: boolean
  data?: T
  message?: string
  error?: string
  warning?: string
}
```

---

## API 模块

所有 API 模块通过 `@xyxandwxx/api-gateway/api` 导出。

```typescript
import {
  usersApi, agentsApi, agentGroupsApi, configApi,
  modelsApi, skillsApi, toolsApi, sessionApi,
  messagesApi, uploadApi, workspaceApi, mcpsApi,
  issuesApi, tasksApi, knowledgeApi
} from '@xyxandwxx/api-gateway/api'
```

### usersApi

用户认证与管理。

| 方法 | 参数 | 返回值 | 说明 |
|------|------|--------|------|
| `register(data)` | `RegisterRequest` | `RegisterResponse` | 用户注册 |
| `login(data)` | `LoginRequest` | `LoginResponse` | 用户登录 |
| `logout()` | - | `{ message }` | 用户登出 |
| `refreshToken(data)` | `RefreshTokenRequest` | `RefreshTokenResponse` | 刷新 Token |
| `getCurrentUser()` | - | `User` | 获取当前用户 |
| `tenantLogin(data)` | `TenantLoginRequest` | `LoginResponse` | 租户登录 |
| `getAllUsers()` | - | `UserListItem[]` | 获取所有用户（管理员） |
| `updateUserAgent(userId, data)` | `string, UpdateUserAgentRequest` | `UserListItem` | 更新用户 Agent 绑定（管理员） |
| `updateMyAgent(data)` | `UpdateUserAgentRequest` | `User` | 更新当前用户的默认智能体 |

```typescript
// 登录
const res = await usersApi.login({ username: 'admin', password: '123456' })
if (res.success) {
  console.log(res.data.accessToken)
}

// 获取当前用户
const user = await usersApi.getCurrentUser()
```

### agentsApi

智能体管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getAll()` | - | 获取所有智能体 |
| `getOne(name)` | `string` | 获取单个智能体 |
| `create(agent)` | `IAgent` | 创建智能体 |
| `update(name, agent)` | `string, Partial<IAgent>` | 更新智能体 |
| `delete(name)` | `string` | 删除智能体 |
| `disable(name, disabled)` | `string, boolean` | 禁用/启用智能体 |
| `batchDisable(names, disabled)` | `string[], boolean` | 批量禁用/启用 |
| `batchDelete(names)` | `string[]` | 批量删除 |
| `clone(name, newName)` | `string, string` | 克隆智能体 |

### agentGroupsApi

智能体组管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getAll()` | - | 获取所有组 |
| `create(name, describe?, entryAgent?)` | `string, string?, string?` | 创建组 |
| `update(name, data)` | `string, Partial<AgentGroup>` | 更新组信息 |
| `updateDescription(name, describe)` | `string, string` | 更新组描述 |
| `updateEntryAgent(name, entryAgent)` | `string, string` | 更新入口智能体 |
| `delete(name)` | `string` | 删除组 |
| `batchDelete(names)` | `string[]` | 批量删除 |
| `rename(name, newName)` | `string, string` | 重命名组 |
| `getMembers(name)` | `string` | 获取组成员 |
| `addMember(groupName, agentName)` | `string, string` | 添加成员 |
| `removeMember(groupName, agentName)` | `string, string` | 移除成员 |
| `export(groupName)` | `string` | 导出组（Blob） |
| `checkImport(file)` | `File` | 检查导入冲突 |
| `import(file, overwrite)` | `File, boolean` | 导入组 |

### configApi

系统配置管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `get()` | - | 获取配置 |
| `update(config)` | `Partial<IPowerClawConfig>` | 更新配置 |

### modelsApi

模型管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getAll()` | - | 获取所有支持的模型 |
| `getContext()` | - | 获取当前模型配置 |
| `updateContext(context)` | `UseModelContext[]` | 整体更新模型配置 |
| `addContext(context)` | `UseModelContext` | 新增单个模型配置 |
| `updateContextById(modelId, context)` | `string, Partial<UseModelContext>` | 更新单个配置 |
| `removeContext(modelId)` | `string` | 删除单个配置 |
| `create(model)` | `Partial<ModelInfo>` | 新增自定义模型 |
| `update(modelId, updates)` | `string, Partial<ModelInfo>` | 更新模型信息 |
| `delete(modelId)` | `string` | 删除模型 |
| `addApiKey(modelId, apiKey)` | `string, string` | 添加 API Key |
| `removeApiKey(modelId, index)` | `string, number` | 删除 API Key |

### skillsApi

技能管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getAll()` | - | 获取所有技能 |
| `getOne(name)` | `string` | 获取单个技能 |
| `create(skill)` | `ISkill` | 创建技能 |
| `update(name, skill)` | `string, Partial<ISkill>` | 更新技能 |
| `delete(name)` | `string` | 删除技能 |
| `disable(name, disabled)` | `string, boolean` | 禁用/启用 |
| `upload(file)` | `File` | 导入技能（zip） |

### toolsApi

工具管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getAll()` | - | 获取所有工具 |
| `getOne(name)` | `string` | 获取单个工具 |
| `test(toolName, params)` | `string, any` | 测试工具 |

### sessionApi

会话管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getSessionOverview()` | - | 获取当前会话概览 |

### messagesApi

消息管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getMessages(sessionId, params?)` | `string, { limit?, offset?, beforeTimestamp? }` | 获取历史消息（分页） |
| `getSessionOverview(sessionId)` | `string` | 获取会话概览 |
| `getHistorySessions()` | - | 获取用户的会话历史列表 |
| `deleteMessage(sessionId, messageId, agentName)` | `string, string, string` | 删除指定消息 |

### uploadApi

文件上传。

| 方法 | 参数 | 说明 |
|------|------|------|
| `uploadFile(file)` | `File` | 上传单个文件，返回 `DocumentInfo` |
| `uploadFiles(files)` | `File[]` | 上传多个文件，返回 `DocumentInfo[]` |

### workspaceApi

工作空间文件管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getWorkspaceDir(sessionId?)` | `string?` | 获取工作目录路径 |
| `listFiles(relativePath?, sessionId?)` | `string?, string?` | 列出文件/目录 |
| `readFile(relativePath, sessionId?)` | `string, string?` | 读取文本文件 |
| `downloadFile(relativePath, sessionId?)` | `string, string?` | 下载文件（Blob） |

### mcpsApi

MCP 服务管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getAll()` | - | 获取所有 MCP 服务 |
| `create(name, config)` | `string, MCPClientConfig` | 添加 MCP 服务 |
| `update(name, config)` | `string, MCPClientConfig` | 更新配置 |
| `delete(name)` | `string` | 删除服务 |
| `reload(name)` | `string` | 重新加载服务 |

### issuesApi

问题看板管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getBoards(sessionId)` | `string` | 获取所有看板 |
| `getBoard(sessionId, boardId)` | `string, string` | 获取单个看板 |
| `createBoard(sessionId, title, describe?)` | `string, string, string?` | 创建看板 |
| `updateBoard(sessionId, boardId, data)` | `string, string, object` | 更新看板 |
| `deleteBoard(sessionId, boardId)` | `string, string` | 删除看板 |
| `getSubscribes(sessionId, boardId)` | `string, string` | 获取订阅者 |
| `addSubscribe(sessionId, boardId, name, type)` | `string, string, string, string` | 添加订阅者 |
| `removeSubscribe(sessionId, boardId, name, type)` | `string, string, string, string` | 移除订阅者 |
| `getBoardMessages(sessionId, boardId, subscriber?)` | `string, string, string?` | 获取看板消息 |

### tasksApi

定时任务管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `getTasks()` | - | 获取任务列表 |
| `getTask(taskId)` | `string` | 获取任务详情 |

### knowledgeApi

知识库管理。

| 方法 | 参数 | 说明 |
|------|------|------|
| `listGroups()` | - | 获取知识库组列表 |
| `isConfigured()` | - | 检查 RAG 服务器是否已配置 |

---

## 类型定义

### 核心类型

```typescript
import type {
  Agent, User, HistoryMessage, SessionOverview,
  IAgent, AgentGroup, ISkill, ITools, ITask,
  ModelInfo, UseModelContext, McpService
} from '@xyxandwxx/api-gateway'
```

#### Agent

```typescript
interface Agent {
  name: string
  description: string
  avatar?: string
  type?: RunAgentType
  tokens?: number
}
```

#### User

```typescript
interface User {
  id: string
  username: string
  role: 'admin' | 'user' | 'tenant'
  agent?: string
  agentType?: 'agent' | 'group'
  createdAt?: number
  lastLoginAt?: number
  tenantId?: string
}
```

#### HistoryMessage

```typescript
interface HistoryMessage {
  role: MessageRole
  content: string
  reasonContent?: string
  timestamp: number
  documents?: DocumentInfo[]
  id: string
  fromAgent?: string
  toAgent?: string
  toolCalls?: Array<{
    toolName: string
    args: string
    status: 'pending' | 'success' | 'failed'
    result?: string
    error?: string
    timestamp?: number
  }>
  agent?: string
  isStreaming?: boolean
}
```

#### SessionOverview

```typescript
interface SessionOverview {
  tokens?: number
  startTime: number
  endTime: number
  usedModels?: Array<{
    modelId: string
    tokensUsage: {
      promptTokens: number
      completionTokens: number
      totalTokens: number
      cacheTokens: number
    }
  }>
  workspaceDir?: string
  agentContexts: Array<{
    agent: { name: string; describe: string } | null
    tokens?: number
    tokensUsage?: { promptTokens, completionTokens, totalTokens, cacheTokens }
    startTime?: number
    endTime?: number
    messagesCount: number
    toolUsage?: CallUsageData
    skillUsage?: CallUsageData
  }>
}
```

#### DocumentInfo

```typescript
interface DocumentInfo {
  filename: string
  dateFolder: string
  size: number
  path: string
}
```

### 请求/响应类型

```typescript
import type {
  LoginRequest, LoginResponse,
  RegisterRequest, RegisterResponse,
  RefreshTokenRequest, RefreshTokenResponse,
  TenantLoginRequest, UserListItem, UpdateUserAgentRequest
} from '@xyxandwxx/api-gateway'
```

### WebSocket 事件类型

```typescript
import type {
  AssistantMessageEventData,
  ErrorEventData,
  OnceDoneEventData,
  ToolCallBeforeEventData,
  ToolCallSuccessEventData,
  ToolCallFailedEventData,
  AskAgentMessageEventData,
  UserAnswerEventData,
  UpdateAgentTokensEventData,
  ThinkingMessageEventData,
  ThinkingDoneEventData,
  IssueBoardRelpyMessageEventData
} from '@xyxandwxx/api-gateway'
```

---

## 枚举类型

```typescript
import {
  MessageRole, RunAgentType, WorkflowState,
  ChannelMessageType, WorkflowAction,
  LogLevel, TaskType, ToolsLibraryType,
  MCPTransportType, ContextCompactStrategy
} from '@xyxandwxx/api-gateway/enums'
```

### MessageRole

| 值 | 说明 |
|------|------|
| `System` | 系统消息 |
| `User` | 用户消息 |
| `Assistant` | 助手消息 |
| `ToolResult` | 工具结果 |
| `Command` | 命令消息 |
| `Error` | 错误消息 |
| `Option` | 操作消息 |
| `AskUser` | AI 询问用户 |
| `UserAnswer` | 用户回答 |
| `AskAgent` | 智能体间询问 |
| `Timer` | 定时器消息 |

### RunAgentType

| 值 | 说明 |
|------|------|
| `Agent` | 智能体 |
| `Group` | 智能体组 |

### WorkflowState

| 值 | 说明 |
|------|------|
| `Running` | 运行中 |
| `Terminated` | 本次对话结束 |
| `Finished` | 已完成 |

### ChannelMessageType

| 值 | 说明 |
|------|------|
| `ChannelStart` | 通道启动 |
| `OnceDone` | 单次完成 |
| `UserMessage` | 用户消息 |
| `AssistantMessage` | 助手消息 |
| `Error` | 错误 |
| `Done` | 完成 |
| `ToolCallBefore` | 工具调用前 |
| `ToolCallSuccess` | 工具调用成功 |
| `ToolCallFailed` | 工具调用失败 |
| `AskAgentMessage` | 智能体间消息 |
| `AskUserMessage` | 询问用户 |
| `UserAnswer` | 用户回答 |
| `IssueBoardReplyMessage` | 问题看板回复 |
| `UpdateAgentTokens` | Token 更新 |
| `ThinkingMessage` | 思考消息 |
| `ThinkingDone` | 思考完成 |

### MCPTransportType

| 值 | 说明 |
|------|------|
| `STDIO` | 标准输入输出 |
| `HTTP` | HTTP |
| `SSE` | Server-Sent Events |
| `WEBSOCKET` | WebSocket |
| `STREAMABLE_HTTP` | 可流式 HTTP |

---

## 配置

### WebSocket 配置

```typescript
import { setWebSocketConfig, getWebSocketConfig, type WebSocketConfig } from '@xyxandwxx/api-gateway/config'

setWebSocketConfig({
  host: 'your-server',
  port: 3000,
  path: '/ws',
  reconnectDelay: 3000,
  healthCheckInterval: 10000
})

const config = getWebSocketConfig()
```

### 通知处理器

```typescript
import { setNotifyHandler, notify, type NotifyHandler } from '@xyxandwxx/api-gateway/utils'

// 设置全局通知处理器（如 Element Plus 的 ElMessage）
setNotifyHandler({
  success: (msg) => ElMessage.success(msg),
  error: (msg) => ElMessage.error(msg),
  warning: (msg) => ElMessage.warning(msg),
  info: (msg) => ElMessage.info(msg)
})

// 发送通知
notify('success', '操作成功')
```

---

## 典型集成方式

### 与 agent-chat 集成

`agent-chat` 的 `initAgentChatConfig` 会自动调用 `setApiInstance`，无需手动配置：

```typescript
import { initAgentChatConfig } from '@xyxandwxx/agent-chat'

// agent-chat 内部会自动调用 setApiInstance
initAgentChatConfig({
  api: { baseUrl: 'http://localhost:3000/api' }
})

// 之后直接使用 api 模块
import { usersApi } from '@xyxandwxx/api-gateway/api'
const user = await usersApi.getCurrentUser()
```

### 独立使用

```typescript
import { setApiInstance, createStandardInstance } from '@xyxandwxx/api-gateway/client'
import { setNotifyHandler } from '@xyxandwxx/api-gateway/utils'
import { usersApi, agentsApi } from '@xyxandwxx/api-gateway/api'

// 1. 创建并设置 API 实例
const api = await createStandardInstance('http://localhost:3000/api', {
  getToken: () => localStorage.getItem('token'),
  onUnauthorized: () => window.location.href = '/login'
})
setApiInstance(api)

// 2. 设置通知处理器
setNotifyHandler({
  success: (msg) => console.log('✅', msg),
  error: (msg) => console.error('❌', msg),
  warning: (msg) => console.warn('⚠️', msg),
  info: (msg) => console.info('ℹ️', msg)
})

// 3. 使用 API
const agents = await agentsApi.getAll()
```

---

## 开发命令

```bash
# 构建
cd front/packages/api-gateway && pnpm build

# 开发模式
pnpm dev

# 发布
pnpm pub
```

## 构建产物

- `dist/index.js` — 主入口
- `dist/index.d.ts` — TypeScript 类型声明
- `dist/api/` — API 模块
- `dist/types/` — 类型定义
- `dist/config/` — 配置模块
- `dist/utils/` — 工具函数
