# @xyxandwxx/agent-chat 使用文档

Agent Chat UI 组件库，基于 Vue 3 + Element Plus 构建，提供多智能体对话界面。

## 目录

- [安装与引入](#安装与引入)
- [初始化配置](#初始化配置)
- [组件](#组件)
  - [AgentAvatar](#agentavatar)
  - [InputArea](#inputarea)
  - [MessageList](#messagelist)
  - [SampleMessageList](#samplemessagelist)
  - [AgentChatLayout](#agentchatlayout)
  - [SampleChatLayout](#samplechatlayout)
- [状态管理](#状态管理)
  - [useChatStore](#usechatstore)
  - [useUserStore](#useuserstore)
- [类型定义](#类型定义)
- [完整示例](#完整示例)

---

## 安装与引入

```bash
npm install @xyxandwxx/agent-chat
# 或
pnpm add @xyxandwxx/agent-chat
```

**引入组件和样式：**

```typescript
// 引入组件
import { AgentAvatar, InputArea, MessageList, SampleMessageList, AgentChatLayout, SampleChatLayout, useChatStore, useUserStore, initAgentChatConfig } from '@xyxandwxx/agent-chat'

// 引入样式（必须）
import '@xyxandwxx/agent-chat/style.css'
```

**Peer 依赖（需要项目自行安装）：**

- `vue` ^3.5.0
- `pinia` ^2.3.0
- `element-plus` ^2.10.0

---

## 初始化配置

使用组件前，需要先调用 `initAgentChatConfig` 进行配置初始化。

```typescript
import { initAgentChatConfig } from '@xyxandwxx/agent-chat'

// 在应用入口处初始化
initAgentChatConfig({
  tokenStorage: {
    accessTokenKey: 'my_access_token',      // localStorage key
    refreshTokenKey: 'my_refresh_token',
    userInfoKey: 'my_user_info'
  },
  api: {
    baseUrl: 'http://localhost:3000/api'     // REST API 基础 URL
  },
  websocket: {
    host: 'localhost',                        // WebSocket 主机
    port: 3000,                               // WebSocket 端口
    path: '/ws',                              // WebSocket 路径
    reconnectDelay: 3000                      // 重连延迟（毫秒）
  }
})
```

**配置项说明：**

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| `tokenStorage.accessTokenKey` | string | `'power_claw_access_token'` | Access Token 的 localStorage key |
| `tokenStorage.refreshTokenKey` | string | `'power_claw_refresh_token'` | Refresh Token 的 localStorage key |
| `tokenStorage.userInfoKey` | string | `'power_claw_user_info'` | 用户信息的 localStorage key |
| `api.baseUrl` | string | `'http://localhost:3000/api'` | REST API 基础 URL |
| `websocket.host` | string | `'localhost'` | WebSocket 主机地址 |
| `websocket.port` | number | `3000` | WebSocket 端口 |
| `websocket.path` | string | `'/ws'` | WebSocket 路径 |
| `websocket.reconnectDelay` | number | `3000` | 重连延迟（毫秒） |

---

## 组件

### AgentAvatar

智能体头像组件，显示智能体名称的前两个字作为头像。

**Props：**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `agentName` | `string` | *必填* | 智能体名称 |
| `size` | `'small' \| 'medium' \| 'large'` | `'medium'` | 头像尺寸 |
| `isGroup` | `boolean` | `false` | 是否为智能体组样式 |

**尺寸说明：**

| size | 宽高 | 字体大小 |
|------|------|----------|
| `small` | 32px | 12px |
| `medium` | 40px | 14px |
| `large` | 48px | 16px |

**示例：**

```vue
<template>
  <!-- 智能体头像 -->
  <AgentAvatar agent-name="代码助手" size="small" />

  <!-- 智能体组头像 -->
  <AgentAvatar agent-name="开发组" :is-group="true" size="medium" />
</template>

<script setup lang="ts">
import { AgentAvatar } from '@xyxandwxx/agent-chat'
</script>
```

**样式说明：**
- 智能体样式（`isGroup=false`）：灰色背景（`#64748b`）
- 智能体组样式（`isGroup=true`）：橙色渐变背景 + 白色光环

---

### InputArea

消息输入区域组件，支持 @ 智能体选择、# 知识库引用、文件上传。

**Props：**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `isConnected` | `boolean` | *必填* | WebSocket 是否已连接 |
| `isLoading` | `boolean` | *必填* | 是否正在等待 AI 回复 |
| `connectionError` | `string \| null` | `null` | 连接错误信息 |

**Events：**

| 事件名 | 参数 | 说明 |
|--------|------|------|
| `send` | `(message: string, documents: DocumentInfo[], mention?: { type: 'agent' \| 'group'; name: string }, knowledgeIds?: string[])` | 发送消息 |
| `terminate` | - | 终止当前对话 |

**示例：**

```vue
<template>
  <InputArea
    :is-connected="chatStore.isConnected"
    :is-loading="chatStore.isLoading"
    :connection-error="chatStore.connectionError"
    @send="handleSend"
    @terminate="handleTerminate"
  />
</template>

<script setup lang="ts">
import { InputArea, useChatStore } from '@xyxandwxx/agent-chat'
import type { DocumentInfo } from '@xyxandwxx/agent-chat'

const chatStore = useChatStore()

const handleSend = (
  message: string,
  documents: DocumentInfo[],
  mention?: { type: 'agent' | 'group'; name: string },
  knowledgeIds?: string[]
) => {
  // 发送消息到后端
  chatStore.sendMessage(message, documents, mention?.name, knowledgeIds)
}

const handleTerminate = () => {
  chatStore.terminateSession()
}
</script>
```

**功能说明：**

1. **@ 智能体选择**：输入 `@` 触发智能体/智能体组选择面板
2. **# 知识库引用**：输入 `#` 触发知识库选择面板
3. **文件上传**：点击附件按钮上传文件（最大 10MB）
4. **键盘导航**：支持方向键选择、Enter/Tab 确认、Escape 关闭

---

### MessageList

消息列表组件，展示对话历史，支持 Turn-based 时间线布局、工具调用可视化、Markdown 渲染。

**Props：**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `messages` | `Record<string, HistoryMessage[]>` | *必填* | 按智能体分组的消息记录 |
| `currentAgent` | `string` | *必填* | 当前选中的智能体名称 |
| `isGroupChat` | `boolean` | *必填* | 是否为群聊模式 |
| `showToolCallLog` | `boolean` | *必填* | 是否展示工具调用日志 |
| `isLoading` | `boolean` | *必填* | 是否正在加载 |
| `entryAgent` | `string` | `undefined` | 入口智能体名称 |
| `groups` | `AgentGroup[]` | `undefined` | 智能体组列表 |
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |

**Slots：**

| 插槽名 | 说明 |
|--------|------|
| `sticky-header` | 顶部固定区域（可用于放置智能体 Tab 切换） |

**Methods（通过 ref 调用）：**

| 方法名 | 参数 | 说明 |
|--------|------|------|
| `scrollToBottom` | - | 滚动到底部 |

**示例：**

```vue
<template>
  <MessageList
    ref="messageListRef"
    :messages="chatStore.messages"
    :current-agent="chatStore.currentAgent"
    :is-group-chat="isGroupChat"
    :show-tool-call-log="chatStore.showToolCallLog"
    :is-loading="chatStore.isLoading"
    :entry-agent="entryAgent"
    :groups="agentGroups"
    theme="dark"
  >
    <!-- 顶部插槽：智能体 Tab 切换 -->
    <template #sticky-header>
      <div class="agent-tabs">
        <button
          v-for="agent in chatStore.agents"
          :key="agent.name"
          @click="chatStore.currentAgent = agent.name"
        >
          {{ agent.name }}
        </button>
      </div>
    </template>
  </MessageList>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { MessageList, useChatStore } from '@xyxandwxx/agent-chat'

const chatStore = useChatStore()
const messageListRef = ref()

// 手动滚动到底部
const scrollToBottom = () => {
  messageListRef.value?.scrollToBottom()
}
</script>
```

**消息展示说明：**

- **用户消息**：右侧显示，蓝色背景气泡
- **AI 消息**：左侧显示，包含时间线布局
  - 智能体调度（AskAgent）：简略显示调度关系
  - 推理过程（Reason）：可折叠的思考卡片
  - 工具调用（Tool）：显示工具名称、状态、参数和结果
  - 正文内容（Content）：支持 Markdown 渲染
- **错误消息**：红色内联错误提示

---

### SampleMessageList

简洁模式消息列表组件，与 `MessageList` 功能相同但智能体消息展示更精简。

**核心差异：**
- **流式接收中**：显示可折叠的活动日志栏（最多 3 条，FIFO 队列），工具调用、思考过程、正文每行各算 1 条
- **流式完成 / 历史消息**：只展示最终完整的 Markdown 消息，中间步骤全部隐藏

**Props：** 与 `MessageList` 完全一致。

**示例：**

```vue
<template>
  <SampleMessageList
    :messages="chatStore.messages"
    :current-agent="chatStore.currentAgent"
    :is-group-chat="false"
    :show-tool-call-log="true"
    :is-loading="chatStore.isLoading"
    theme="dark"
  />
</template>

<script setup lang="ts">
import { SampleMessageList, useChatStore } from '@xyxandwxx/agent-chat'

const chatStore = useChatStore()
</script>
```

**活动日志说明：**

| 步骤类型 | 计数 | 展示内容 |
|----------|------|----------|
| 智能体调度（AskAgent） | 1 条 | `fromAgent → 唤起 toAgent` |
| 智能体思考（Reason） | 1 条 | `智能体思考 · agent` |
| 工具调用（Tool） | 1 条 | `执行 toolName`（含状态图标） |
| 正文内容（Content） | 每行 1 条 | 截取前 60 字符 |
| 内部步骤（Step） | 1 条 | 工具返回结果 / 执行命令 |

---

### AgentChatLayout

时间线模式布局组件，集成 `MessageList` + `InputArea` + 工具栏，展示完整的步骤时间线。

**Props：**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |
| `showToolbar` | `boolean` | `true` | 是否显示顶部工具栏 |

**Events：**

| 事件名 | 说明 |
|--------|------|
| `login` | 登录事件 |
| `logout` | 登出事件 |
| `newSession` | 新建会话事件 |

**Methods（通过 ref 调用）：**

| 方法名 | 参数 | 说明 |
|--------|------|------|
| `newSession` | - | 创建新会话 |
| `changeSession` | `sessionId: string` | 切换到指定会话 |

**示例：**

```vue
<template>
  <AgentChatLayout
    theme="dark"
    :show-toolbar="true"
    @logout="handleLogout"
  />
</template>

<script setup lang="ts">
import { AgentChatLayout } from '@xyxandwxx/agent-chat'

const handleLogout = () => {
  // 处理登出逻辑
}
</script>
```

---

### SampleChatLayout

简洁模式布局组件，集成 `SampleMessageList` + `InputArea` + 工具栏。流式接收时显示活动日志，完成后只展示最终消息。

**Props：**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |
| `showToolbar` | `boolean` | `true` | 是否显示顶部工具栏 |
| `activityMaxEntries` | `number` | `3` | 思考中...区域最大显示条数 |

**Events / Methods：** 与 `AgentChatLayout` 一致。

**示例：**

```vue
<template>
  <SampleChatLayout
    theme="dark"
    :show-toolbar="true"
    :activity-max-entries="5"
    @logout="handleLogout"
  />
</template>

<script setup lang="ts">
import { SampleChatLayout } from '@xyxandwxx/agent-chat'

const handleLogout = () => {
  // 处理登出逻辑
}
</script>
```

---

## 状态管理

### useChatStore

聊天状态管理，负责 WebSocket 连接、消息收发、会话管理。

**State：**

| 属性 | 类型 | 说明 |
|------|------|------|
| `messages` | `Record<string, HistoryMessage[]>` | 按智能体分组的消息记录 |
| `isConnected` | `boolean` | WebSocket 是否已连接 |
| `currentAgent` | `string` | 当前选中的智能体 |
| `sessionId` | `string` | 当前会话 ID |
| `isLoading` | `boolean` | 是否正在等待 AI 回复 |
| `connectionError` | `string \| null` | 连接错误信息 |
| `agents` | `Agent[]` | 当前会话的智能体列表 |
| `agentTokens` | `Record<string, number>` | 每个智能体的 token 使用量 |
| `showToolCallLog` | `boolean` | 是否展示工具调用日志 |
| `hasMoreMessages` | `Record<string, boolean>` | 是否有更多历史消息 |
| `isLoadingMore` | `boolean` | 是否正在加载更多消息 |

**Actions：**

| 方法名 | 参数 | 返回值 | 说明 |
|--------|------|--------|------|
| `connect` | `accessToken?: string` | `Promise<void>` | 连接 WebSocket 并认证 |
| `disconnect` | - | `void` | 断开连接 |
| `sendMessage` | `content: string, documents?: DocumentInfo[], targetAgent?: string, knowledgeIds?: string[]` | `Promise<void>` | 发送消息 |
| `newSession` | - | `Promise<void>` | 创建新会话 |
| `changeSession` | `targetSessionId: string` | `Promise<void>` | 切换到指定会话 |
| `terminateSession` | - | `Promise<void>` | 终止当前会话 |
| `loadMoreMessages` | `agent?: string` | `Promise<boolean>` | 加载更多历史消息 |

**使用示例：**

```typescript
import { useChatStore } from '@xyxandwxx/agent-chat'

const chatStore = useChatStore()

// 连接并认证
await chatStore.connect(accessToken)

// 发送消息
await chatStore.sendMessage('你好', [], '代码助手')

// 创建新会话
await chatStore.newSession()

// 切换会话
await chatStore.changeSession('session-id-123')

// 终止会话
await chatStore.terminateSession()

// 断开连接
chatStore.disconnect()
```

---

### useUserStore

用户状态管理，负责登录认证、Token 持久化。

**State：**

| 属性 | 类型 | 说明 |
|------|------|------|
| `user` | `User \| null` | 当前用户信息 |
| `accessToken` | `string \| null` | 访问令牌 |
| `refreshToken` | `string \| null` | 刷新令牌 |
| `isLoading` | `boolean` | 是否正在加载 |

**Computed：**

| 属性 | 类型 | 说明 |
|------|------|------|
| `isLoggedIn` | `boolean` | 是否已登录 |
| `isAdmin` | `boolean` | 是否为管理员 |
| `isTenant` | `boolean` | 是否为租户 |

**Actions：**

| 方法名 | 参数 | 返回值 | 说明 |
|--------|------|--------|------|
| `login` | `data: LoginRequest` | `Promise<LoginResponse>` | 用户登录 |
| `tenantLogin` | `data: TenantLoginRequest` | `Promise<LoginResponse>` | 租户登录 |
| `register` | `data: RegisterRequest` | `Promise<any>` | 用户注册 |
| `logout` | - | `Promise<void>` | 用户登出 |
| `refresh` | - | `Promise<TokenResponse>` | 刷新令牌 |
| `fetchCurrentUser` | - | `Promise<User>` | 获取当前用户信息 |
| `initFromStorage` | - | `void` | 从本地存储初始化 |

**使用示例：**

```typescript
import { useUserStore } from '@xyxandwxx/agent-chat'

const userStore = useUserStore()

// 登录
await userStore.login({
  username: 'admin',
  password: '123456'
})

// 检查登录状态
if (userStore.isLoggedIn) {
  console.log('已登录:', userStore.user?.username)
}

// 登出
await userStore.logout()
```

---

## 类型定义

从 `@xyxandwxx/api-gateway` 重导出的类型：

```typescript
// 智能体
interface Agent {
  name: string
  description: string
}

// 智能体组
interface AgentGroup {
  name: string
  describe: string
  members: string[]
}

// 历史消息
interface HistoryMessage {
  id: string
  role: MessageRole
  content: string
  agent: string
  timestamp: number
  isStreaming?: boolean
  toolCalls?: ToolCall[]
  fromAgent?: string
  documents?: DocumentInfo[]
}

// 文档信息
interface DocumentInfo {
  fileName: string
  fileUrl: string
  fileSize?: number
}

// 会话概览
interface SessionOverview {
  // ...token 使用量、模型信息等
}

// 消息角色枚举
enum MessageRole {
  User = 'user',
  Assistant = 'assistant',
  System = 'system',
  Tool = 'tool',
  AskAgent = 'askAgent',
  AskUser = 'askUser',
  UserAnswer = 'userAnswer',
  ToolResult = 'toolResult',
  Command = 'command',
  Option = 'option',
  Error = 'error'
}
```

---

## 完整示例

```vue
<template>
  <div class="chat-container">
    <!-- 消息列表 -->
    <MessageList
      :messages="chatStore.messages"
      :current-agent="chatStore.currentAgent"
      :is-group-chat="false"
      :show-tool-call-log="true"
      :is-loading="chatStore.isLoading"
      theme="dark"
    >
      <template #sticky-header>
        <div class="agent-tabs">
          <AgentAvatar
            v-for="agent in chatStore.agents"
            :key="agent.name"
            :agent-name="agent.name"
            size="small"
            @click="chatStore.currentAgent = agent.name"
          />
        </div>
      </template>
    </MessageList>

    <!-- 输入区域 -->
    <InputArea
      :is-connected="chatStore.isConnected"
      :is-loading="chatStore.isLoading"
      :connection-error="chatStore.connectionError"
      @send="handleSend"
      @terminate="handleTerminate"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import {
  AgentAvatar,
  InputArea,
  MessageList,
  useChatStore,
  useUserStore,
  initAgentChatConfig
} from '@xyxandwxx/agent-chat'
import '@xyxandwxx/agent-chat/style.css'
import type { DocumentInfo } from '@xyxandwxx/agent-chat'

// 初始化配置
initAgentChatConfig({
  api: { baseUrl: 'http://localhost:3000/api' },
  websocket: { host: 'localhost', port: 3000, path: '/ws' }
})

const chatStore = useChatStore()
const userStore = useUserStore()

// 页面加载时连接
onMounted(async () => {
  // 确保已登录
  if (!userStore.isLoggedIn) {
    await userStore.login({ username: 'admin', password: '123456' })
  }

  // 连接 WebSocket
  await chatStore.connect(userStore.accessToken!)
})

// 页面卸载时断开
onUnmounted(() => {
  chatStore.disconnect()
})

// 发送消息
const handleSend = (
  message: string,
  documents: DocumentInfo[],
  mention?: { type: 'agent' | 'group'; name: string },
  knowledgeIds?: string[]
) => {
  chatStore.sendMessage(message, documents, mention?.name, knowledgeIds)
}

// 终止会话
const handleTerminate = () => {
  chatStore.terminateSession()
}
</script>

<style scoped>
.chat-container {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.agent-tabs {
  display: flex;
  gap: 8px;
  padding: 8px 0;
  cursor: pointer;
}
</style>
```

---

## 常见问题

### 1. 如何切换主题？

通过 `MessageList` 的 `theme` 属性切换：

```vue
<MessageList theme="light" />  <!-- 亮色主题 -->
<MessageList theme="dark" />   <!-- 暗色主题（默认） -->
```

### 2. 如何实现群聊模式？

设置 `isGroupChat` 为 `true`，并提供 `groups` 属性：

```vue
<MessageList
  :is-group-chat="true"
  :groups="agentGroups"
/>
```

### 3. 如何加载更多历史消息？

`MessageList` 内置了滚动加载功能，当滚动到顶部时自动触发 `loadMoreMessages`。

### 4. 如何自定义 Token 存储位置？

通过 `initAgentChatConfig` 的 `tokenStorage` 配置自定义 localStorage key：

```typescript
initAgentChatConfig({
  tokenStorage: {
    accessTokenKey: 'custom_access_token',
    refreshTokenKey: 'custom_refresh_token',
    userInfoKey: 'custom_user_info'
  }
})
```

### 5. 如何切换消息列表模式？

使用不同的布局组件：

```vue
<!-- 时间线模式：展示完整步骤（工具调用、思考过程等） -->
import { AgentChatLayout } from '@xyxandwxx/agent-chat'

<!-- 简洁模式：流式时显示活动日志，完成后只显示最终消息 -->
import { SampleChatLayout } from '@xyxandwxx/agent-chat'
```

也可以直接使用消息列表组件自行组合：

```vue
import { MessageList } from '@xyxandwxx/agent-chat'       // 时间线模式
import { SampleMessageList } from '@xyxandwxx/agent-chat'  // 简洁模式
```

### 6. 如何处理连接断开？

监听 `chatStore.isConnected` 和 `chatStore.connectionError` 状态：

```typescript
watch(() => chatStore.isConnected, (connected) => {
  if (!connected) {
    console.log('连接断开，正在重连...')
  }
})

watch(() => chatStore.connectionError, (error) => {
  if (error) {
    ElMessage.error(error)
  }
})
```
