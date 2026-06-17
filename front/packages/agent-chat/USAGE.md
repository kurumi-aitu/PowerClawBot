# Agent Chat 使用文档

`@xyxandwxx/agent-chat` 是基于 Vue 3 的聊天 UI 组件库，提供多智能体对话界面。支持 WebSocket 实时通信、流式消息展示、工具调用可视化、Turn-based 时间线布局、亮暗主题切换。

## 安装

```bash
# 安装组件库
npm install @xyxandwxx/agent-chat

# 安装 peerDependencies（如果尚未安装）
npm install element-plus pinia vue
```

## 快速开始

```typescript
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import { initAgentChatConfig } from '@xyxandwxx/agent-chat'
import '@xyxandwxx/agent-chat/style.css'

// 初始化配置（必须在使用组件前调用）
initAgentChatConfig({
  api: { baseUrl: 'http://your-server:3000/api' },
  websocket: { host: 'your-server', port: 3000, path: '/ws' }
})
```

---

## 导出接口

### 入口 `@xyxandwxx/agent-chat`

```typescript
// 组件
export { AgentAvatar, InputArea, MessageBubble, MessageList, SampleMessageList, TokensBar }

// 布局组件
export { TimelineChatLayout, SampleChatLayout }

// 配置与工具函数
export { initAgentChatConfig, getTokenStorageConfig, getApiInstance }
export { setToken, clearToken }
export type { AgentChatConfig, ApiConfig, TokenStorageConfig }

// 状态管理
export { useChatStore, useUserStore }
export type { AuthErrorCode, AuthResult }
```

### 样式

```typescript
import '@xyxandwxx/agent-chat/style.css'
```

---

## 配置初始化

使用模块前需要初始化配置，通常在应用入口处调用：

```typescript
import { initAgentChatConfig } from '@xyxandwxx/agent-chat'

// 使用默认配置（localhost:3000）
initAgentChatConfig({})

// 完整配置示例
initAgentChatConfig({
  // API 配置
  api: {
    baseUrl: 'http://your-server:3000/api',
    // 或者传入已有的 axios 实例
    // instance: existingAxiosInstance
  },
  // WebSocket 配置
  websocket: {
    host: 'your-server',
    port: 3000,
    path: '/ws',
    reconnectDelay: 3000
  },
  // Token 存储配置（可选）
  tokenStorage: {
    token: '',                            // 当前 token（内存中）
    tokenKey: 'my_token',                 // localStorage key
    userInfoKey: 'my_user_info'
  }
})
```

**配置说明：**

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `api.baseUrl` | REST API 基础 URL | `http://localhost:3000/api` |
| `api.instance` | 已有的 axios 实例（如果提供，将直接使用而不创建新实例） | - |
| `websocket.host` | WebSocket 主机地址 | `localhost` |
| `websocket.port` | WebSocket 端口 | `3000` |
| `websocket.path` | WebSocket 路径 | `/ws` |
| `websocket.reconnectDelay` | 重连延迟（毫秒） | `3000` |
| `tokenStorage.token` | 当前 Token（内存） | `''` |
| `tokenStorage.tokenKey` | Token 的 localStorage key | `power_claw_token` |
| `tokenStorage.userInfoKey` | 用户信息的 localStorage key | `power_claw_user_info` |

### Token 管理工具函数

```typescript
import { setToken, clearToken, getTokenStorageConfig } from '@xyxandwxx/agent-chat'

// 手动设置 token（使请求拦截器立即生效）
setToken('your-token')

// 清除 token
clearToken()

// 获取当前 Token 存储配置
const config = getTokenStorageConfig()
```

### axios 实例

配置初始化时会自动创建 axios 实例，包含：
- **请求拦截器**：自动从内存或 localStorage 获取 token 并填入 `Authorization` header
- **响应拦截器**：对非 200 状态码进行处理
  - 401/403 → 触发 Token 异常回调（可通过 `setOnTokenExpired` 注册）
  - 其他错误 → 返回 `Promise.reject`

也可以传入已有的 axios 实例：

```typescript
import { initAgentChatConfig, getApiInstance } from '@xyxandwxx/agent-chat'

// 方式一：初始化时传入
initAgentChatConfig({
  api: { instance: myAxiosInstance }
})

// 方式二：初始化后获取自动创建的实例
const api = initAgentChatConfig({ api: { baseUrl: '...' } })
// 或
const api = getApiInstance()
```

---

## 组件详解

### TimelineChatLayout

完整聊天布局组件（Turn-based 时间线样式），集成了 MessageList 和 InputArea。

**Props:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |
| `showAgentInfo` | `boolean` | `false` | 是否显示当前聊天智能体/组信息 |
| `defaultQuerys` | `string[]` | `[]` | 默认查询列表（消息为空时显示） |
| `groups` | `AgentGroup[]` | `[]` | 智能体分组列表（用于判断目标是 agent 还是 group） |
| `showTokensBar` | `boolean` | `false` | 是否显示上下文窗口能量条 |
| `isUserDefaultAvatar` | `boolean` | `true` | 用户是否使用默认头像（true 时显示通用图标，false 时显示用户名前2字符） |

**Methods (via ref):**

| 方法 | 参数 | 说明 |
|------|------|------|
| `newSession()` | - | 新建会话 |
| `changeSession(sessionId)` | `sessionId: string` | 切换到指定会话 |

**使用示例：**

```vue
<template>
  <TimelineChatLayout
    ref="chatRef"
    theme="dark"
    :show-agent-info="true"
    :show-tokens-bar="true"
    :default-querys="['你好', '帮我写代码']"
    :groups="agentGroups"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { TimelineChatLayout } from '@xyxandwxx/agent-chat'

const chatRef = ref()

// 新建会话
chatRef.value?.newSession()

// 切换会话
chatRef.value?.changeSession('session-id')
</script>
```

---

### SampleChatLayout

简洁聊天布局组件，流式接收时显示「思考中...」活动卡片，完成后显示最终回复。

**Props:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |
| `activityMaxEntries` | `number` | `5` | 思考中...区域最大显示条数 |
| `showAgentInfo` | `boolean` | `false` | 是否显示当前聊天智能体/组信息 |
| `isEnableFile` | `boolean` | `true` | 是否启用文件上传功能 |
| `placeholder` | `string` | `''` | 自定义占位符文本，支持打字机效果 |
| `defaultQuerys` | `string[]` | `[]` | 默认查询列表（消息为空时显示） |
| `groups` | `AgentGroup[]` | `[]` | 智能体分组列表 |
| `showTokensBar` | `boolean` | `false` | 是否显示上下文窗口能量条 |
| `isUserDefaultAvatar` | `boolean` | `true` | 用户是否使用默认头像 |

**Methods (via ref):** 同 TimelineChatLayout

**使用示例：**

```vue
<template>
  <SampleChatLayout
    ref="chatRef"
    theme="dark"
    :activity-max-entries="10"
    :is-enable-file="true"
    placeholder="输入你的问题..."
  />
</template>
```

---

### MessageList

消息列表主组件（Turn-based 时间线），由 TimelineChatLayout 内部使用。

**Props:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `messages` | `Record<string, HistoryMessage[]>` | - | 按智能体分组的消息记录 |
| `currentAgent` | `string` | - | 当前选中的智能体名称 |
| `isGroupChat` | `boolean` | - | 是否为群聊模式 |
| `showToolCallLog` | `boolean` | - | 是否展示工具调用日志 |
| `isLoading` | `boolean` | - | 是否正在等待 AI 回复 |
| `entryAgent` | `string?` | - | 入口智能体名称 |
| `groups` | `AgentGroup[]?` | - | 智能体分组列表 |
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |
| `defaultQuerys` | `string[]` | `[]` | 默认查询列表（消息为空时显示） |
| `isUserDefaultAvatar` | `boolean` | `true` | 用户是否使用默认头像 |

**Events:**

| 事件 | 参数 | 说明 |
|------|------|------|
| `select-query` | `query: string` | 用户点击默认查询卡片 |

**Slots:**

| 插槽 | 说明 |
|------|------|
| `sticky-header` | 吸顶头部区域（如 AgentTabs） |

**Methods (via ref):**

| 方法 | 说明 |
|------|------|
| `scrollToBottom()` | 滚动到底部 |

**核心架构 — Turn-based 时间线:**

消息通过 `turns` 计算属性聚合为对话回合：

```typescript
interface Turn {
  userMsg: HistoryMessage | null;  // 用户消息
  steps: InternalStep[];           // 所有步骤（按时间顺序）
}

interface InternalStep {
  type: 'ask' | 'reason' | 'tool' | 'step' | 'content';
  msg: HistoryMessage;
  tool?: ToolCall;
}
```

- **用户消息**: 右对齐气泡，时间显示在气泡内部右上角
- **AI 消息**: 左对齐，Header（头像 + 智能体名称 + 时间）+ 时间线内容
- **时间线步骤类型**:
  - `ask` — 智能体调度（简略显示）
  - `reason` — 智能体思考（可折叠卡片，BrainCircuit 图标）
  - `tool` — 工具调用（根据 toolName 分为 4 类卡片）
  - `content` — 正文内容（Markdown 渲染）
  - `step` — 其他内部步骤（ToolResult, Command 等）

**工具卡片分类:**

| 类型 | 触发条件 | 图标 | 颜色 |
|------|----------|------|------|
| 智能体思考 | `type === 'reason'` | BrainCircuit | emerald |
| 智能体调度 | `toolName === 'runAgent'` | Cpu | purple |
| 加载技能 | `toolName === 'loadSkill'` | BookOpen | amber |
| 工具调用 | 其他工具 | Wrench | yellow |

---

### SampleMessageList

简洁消息列表组件，由 SampleChatLayout 内部使用。流式接收时显示「思考中...」活动卡片，完成后显示最终回复。

**额外 Props（相比 MessageList）:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `activityMaxEntries` | `number` | `5` | 思考中...区域最大显示条数 |

**流式状态展示:**
- 流式接收中：显示可折叠的「思考中...」卡片，包含活动条目列表（智能体调度、思考、工具调用、内容预览）
- 接收完成：显示最终回复内容（Markdown 渲染）

---

### AgentAvatar

智能体头像组件，支持多种显示模式。

**Props:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `src` | `string` | `''` | 图片 URL（优先级最高） |
| `emoji` | `string` | `''` | Emoji 头像 |
| `svg` | `string` | `''` | SVG 内容 |
| `text` | `string` | `''` | 文字头像（取前2个字符） |
| `agentName` | `string` | `''` | 智能体名称（兼容旧接口，等同于 text） |
| `size` | `'small' \| 'medium' \| 'large'` | `'medium'` | 尺寸 |
| `color` | `string` | `''` | 自定义背景色（不设置时根据文字自动生成） |
| `isGroup` | `boolean` | `false` | 是否为群组（使用 amber 渐变样式） |

**显示优先级:** src > emoji > svg > text/agentName > 默认 User 图标

---

### InputArea

消息输入区域组件，支持 @ 智能体选择、# 知识库引用、文件上传。

**Props:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `isConnected` | `boolean` | - | WebSocket 是否已连接 |
| `isLoading` | `boolean` | - | 是否正在等待 AI 回复 |
| `connectionError` | `string \| null` | `null` | 连接错误信息 |
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |
| `showAgentInfo` | `boolean` | `false` | 是否显示当前聊天智能体/组信息 |
| `isEnableFile` | `boolean` | `true` | 是否启用文件上传功能 |
| `placeholder` | `string` | `''` | 自定义占位符文本，支持打字机效果 |
| `showTokensBar` | `boolean` | `false` | 是否显示上下文窗口能量条 |
| `currentAgentName` | `string` | `''` | 当前智能体名称（用于能量条显示） |
| `agentTokens` | `Record<string, number>` | `{}` | 各智能体的 token 数量映射 |

**Events:**

| 事件 | 参数 | 说明 |
|------|------|------|
| `send` | `(message, documents, mention?, knowledgeIds?)` | 发送消息 |
| `terminate` | - | 终止当前会话 |

**Methods (via ref):**

| 方法 | 说明 |
|------|------|
| `placeholder` | 当前完整的占位符文本 |

**功能特性:**

- **@ 智能体选择**: 输入 `@` 触发面板，支持键盘导航（上下箭头 + Enter/Tab）
- **# 知识库引用**: 输入 `#` 触发知识库选择面板，支持多选
- **文件上传**: 通过 Element Plus Upload 组件，最大 10MB，上传后附带 DocumentInfo
- **智能体绑定**: 未 @ 指定时使用用户绑定的默认智能体
- **打字机效果**: 占位符文本自动打字机效果，可自定义文本

---

### TokensBar

上下文窗口能量条组件，显示智能体的 token 使用量。

**Props:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `agentName` | `string` | - | 当前智能体名称 |
| `tokens` | `number` | - | 当前 token 数量 |
| `maxTokens` | `number` | `1048576` (1M) | 最大 token 容量 |

**颜色阈值:**
- < 128K: 绿色（emerald）
- 128K ~ 256K: 橙色（amber）
- \> 256K: 红色（red）

---

### MessageBubble

单条消息气泡组件（备用组件，MessageList 内部使用自己的渲染逻辑）。

**Props:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `message` | `HistoryMessage` | - | 消息对象 |
| `showToolCalls` | `boolean` | - | 是否展示工具调用 |
| `selected` | `boolean` | `false` | 是否选中 |
| `senderName` | `string` | - | 发送者名称 |

---

## 状态管理

### useChatStore

聊天核心状态管理，负责 WebSocket 连接、消息收发、会话管理。

**State:**

| 字段 | 类型 | 说明 |
|------|------|------|
| `messages` | `Record<string, HistoryMessage[]>` | 按智能体分组的消息 |
| `isConnected` | `boolean` | WebSocket 连接状态 |
| `currentAgent` | `string` | 当前智能体 |
| `sessionId` | `string` | 当前会话 ID |
| `isLoading` | `boolean` | 是否等待 AI 回复 |
| `connectionError` | `string \| null` | 连接错误信息 |
| `authErrorCode` | `AuthErrorCode \| null` | 认证错误码 |
| `agents` | `Agent[]` | 当前会话的智能体列表 |
| `agentTokens` | `Record<string, number>` | 每个智能体的 token 数量 |
| `showToolCallLog` | `boolean` | 是否展示工具调用日志 |
| `hasMoreMessages` | `Record<string, boolean>` | 是否有更多消息 |
| `isLoadingMore` | `boolean` | 是否加载更多中 |

**Actions:**

| 方法 | 说明 |
|------|------|
| `connect(sessionId?)` | 连接 WebSocket 并认证（需先登录） |
| `disconnect()` | 断开连接 |
| `sendMessage(content, documents?, targetAgent?, knowledgeIds?)` | 发送消息 |
| `newSession()` | 新建会话 |
| `changeSession(sessionId)` | 切换会话历史 |
| `terminateSession()` | 终止当前会话 |
| `loadMoreMessages(agent?)` | 加载更多历史消息 |
| `setOnTokenExpired(callback)` | 设置 Token 异常回调（401/403 或认证失败时触发） |
| `setOnIssueBoardReply(callback)` | 设置问题看板回复消息回调 |
| `setOnSessionChanged(callback)` | 设置会话变更回调（首次加载/新建/切换时触发） |

**回调示例:**

```typescript
const chatStore = useChatStore()

// Token 异常回调
chatStore.setOnTokenExpired((code: AuthErrorCode, message: string) => {
  console.error('Token 异常:', code, message)
  // 跳转登录页等
})

// 会话变更回调
chatStore.setOnSessionChanged((sessionId: string, type: 'init' | 'new' | 'switch') => {
  console.log('会话变更:', sessionId, type)
})

// 问题看板回复回调
chatStore.setOnIssueBoardReply((data) => {
  console.log('问题看板回复:', data)
})
```

**认证流程:**

1. `connect()` → 从 userStore 读取 token → 建立 WebSocket 连接
2. `authenticate(token)` → 调用 `messageChannel/handleAuth`
3. 认证成功 → 获取 `sessionId` → `loadInitialHistory()` → `startChannel()`
4. 认证失败 → 根据错误码处理，触发 `onTokenExpired` 回调

---

### useUserStore

用户认证状态管理。

**State:**

| 字段 | 类型 | 说明 |
|------|------|------|
| `user` | `User \| null` | 当前用户信息 |
| `token` | `string \| null` | 访问令牌 |
| `isLoading` | `boolean` | 是否加载中 |

**Computed:**

| 属性 | 说明 |
|------|------|
| `isLoggedIn` | 是否已登录（token 和 user 都存在） |

**Actions:**

| 方法 | 说明 |
|------|------|
| `init(params?)` | 初始化：从 localStorage 恢复 token 并调用 `/me` 验证 |
| `login(data)` | 用户登录（成功后自动保存 user + token） |
| `tenantLogin(data)` | 租户登录（token 需提前设置到请求头） |
| `logout()` | 用户登出（清除本地状态并通知后端） |
| `setToken(token)` | 手动设置 token |
| `setUser(user)` | 手动设置用户信息 |
| `setTokenStorageKey(key)` | 设置 token 的 localStorage key（需在 init 前调用） |
| `setOnTokenExpiredCallback(cb)` | 设置 token 异常回调（/me 失败或 HTTP 401/403 时触发） |

**初始化流程:**

```typescript
import { useUserStore } from '@xyxandwxx/agent-chat'

const userStore = useUserStore()

// 注册 token 异常回调
userStore.setOnTokenExpiredCallback(() => {
  // 跳转登录页等
})

// 初始化（自动从 localStorage 读取 token 并调 /me 验证）
await userStore.init()

// 或者直接传入 token
await userStore.init({ token: 'your-token' })
```

**持久化:** Token 存储在 `localStorage`，Key 可通过 `initAgentChatConfig` 或 `setTokenStorageKey` 配置。

---

## 后端依赖（gateway）

### REST API

| 接口 | 用途 |
|------|------|
| `GET /api/messages/:sessionId` | 获取历史消息（分页） |
| `GET /api/messages/:sessionId/overview` | 获取会话概览 |
| `POST /api/upload` | 文件上传 |
| `GET /api/agents` | 获取所有智能体 |
| `GET /api/agent-groups` | 获取智能体组 |
| `GET /api/knowledge/groups` | 获取知识库组列表 |
| `GET /api/users/me` | 获取当前用户 |
| `POST /api/users/login` | 用户登录 |
| `POST /api/users/tenant-login` | 租户登录 |
| `POST /api/users/register` | 用户注册 |
| `POST /api/users/logout` | 用户登出 |
| `POST /api/users/refresh` | 刷新 Token |

### WebSocket（JSON-RPC 2.0）

**连接地址**: 使用配置中的 `websocket.host`、`websocket.port`、`websocket.path` 构建

**请求（前端→后端）:**

| 方法 | 说明 |
|------|------|
| `messageChannel/handleAuth` | 认证 |
| `messageChannel/startChannel` | 启动消息通道 |
| `messageChannel/fromWebUserMessage` | 发送用户消息 |
| `messageChannel/startNewSession` | 开始新会话 |
| `messageChannel/switchToHistory` | 切换到历史会话 |
| `onWeb/terminateSession` | 终止会话 |

**事件（后端→前端）:**

| 事件 | 说明 |
|------|------|
| `onWeb/userMessage` | 用户消息回显 |
| `onWeb/assistantMessage` | 流式接收 AI 消息 |
| `onWeb/thinkingMessage` | 流式接收思考消息 |
| `onWeb/thinkingDone` | 思考完成 |
| `onWeb/done` | 所有 AI 回答完成 |
| `onWeb/error` | 错误消息 |
| `onWeb/agentDone` | 特定智能体回答完成 |
| `onWeb/askAgentMessage` | 智能体间消息 |
| `onWeb/askUserMessage` | 智能体询问用户 |
| `onWeb/userAnswer` | 用户回答智能体 |
| `onWeb/toolCallBefore` | 工具调用开始 |
| `onWeb/toolCallSuccess` | 工具调用成功 |
| `onWeb/toolCallFailed` | 工具调用失败 |
| `onWeb/updateAgentTokens` | 智能体 token 数量更新 |
| `onWeb/issueBoardReplyMessage` | 问题看板回复消息 |

---

## 开发命令

```bash
# 构建
cd front/packages/agent-chat && pnpm build

# 开发模式（监听文件变化自动构建）
pnpm dev

# 发布组件（需要设置 CNB_TOKEN 环境变量）
pnpm pub
```

## 构建产物

- `dist/index.js` — 组件逻辑
- `dist/index.css` — 样式
- `dist/index.d.ts` — TypeScript 类型声明
