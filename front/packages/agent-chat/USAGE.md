# Agent Chat 使用指南

## 安装

```bash
npm install @xyxandwxx/agent-chat

# 安装 peerDependencies
npm install element-plus pinia vue
```

## 快速开始

### 1. 初始化配置

在应用入口（如 `main.ts`）中调用 `initAgentChatConfig`：

```typescript
import { initAgentChatConfig } from '@xyxandwxx/agent-chat'

initAgentChatConfig({
  api: {
    baseUrl: 'http://your-server:3000/api'
  },
  websocket: {
    host: 'your-server',
    port: 3000,
    path: '/ws',
    reconnectDelay: 3000
  }
})
```

**配置说明：**

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `api.baseUrl` | REST API 基础 URL | `http://localhost:3000/api` |
| `websocket.host` | WebSocket 主机地址 | `localhost` |
| `websocket.port` | WebSocket 端口 | `3000` |
| `websocket.path` | WebSocket 路径 | `/ws` |
| `websocket.reconnectDelay` | 重连延迟（毫秒） | `3000` |
| `tokenStorage.accessTokenKey` | Access Token 的 localStorage key | `power_claw_access_token` |
| `tokenStorage.refreshTokenKey` | Refresh Token 的 localStorage key | `power_claw_refresh_token` |
| `tokenStorage.userInfoKey` | 用户信息的 localStorage key | `power_claw_user_info` |

### 2. 引入样式

```typescript
import '@xyxandwxx/agent-chat/style.css'
```

### 3. 使用布局组件

```vue
<template>
  <SampleChatLayout
    ref="chatRef"
    theme="dark"
    :show-agent-info="true"
    :is-enable-file="true"
    :default-querys="['你好', '帮我写代码']"
    :groups="agentGroups"
    @logout="handleLogout"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { SampleChatLayout } from '@xyxandwxx/agent-chat'
import type { AgentGroup } from '@xyxandwxx/api-gateway'

const chatRef = ref()
const agentGroups = ref<AgentGroup[]>([])

// 新建会话
const handleNewSession = () => {
  chatRef.value?.newSession()
}

// 切换到历史会话
const handleSwitchSession = (sessionId: string) => {
  chatRef.value?.changeSession(sessionId)
}
</script>
```

---

## 布局组件

### SampleChatLayout

简洁聊天布局，消息流式接收时显示"思考中..."折叠卡片。

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |
| `showAgentInfo` | `boolean` | `false` | 是否显示当前聊天智能体/组信息 |
| `isEnableFile` | `boolean` | `true` | 是否启用文件上传 |
| `placeholder` | `string` | `''` | 输入框占位符（支持打字机效果） |
| `activityMaxEntries` | `number` | `5` | 思考中...区域最大显示条数 |
| `defaultQuerys` | `string[]` | `[]` | 消息为空时显示的默认查询列表 |
| `groups` | `AgentGroup[]` | `[]` | 智能体分组列表（用于判断 agent/group） |

**Methods（通过 ref 调用）：**

| 方法 | 参数 | 说明 |
|------|------|------|
| `newSession()` | - | 新建会话 |
| `changeSession(sessionId)` | `sessionId: string` | 切换到指定历史会话 |

### TimelineChatLayout

时间线聊天布局，展示完整的工具调用、思考过程等步骤。

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |
| `showAgentInfo` | `boolean` | `false` | 是否显示当前聊天智能体/组信息 |
| `defaultQuerys` | `string[]` | `[]` | 消息为空时显示的默认查询列表 |
| `groups` | `AgentGroup[]` | `[]` | 智能体分组列表 |

**Methods：** 同 `SampleChatLayout`。

---

## 组件

### InputArea

消息输入区域，支持 `@` 智能体选择、`#` 知识库引用、文件上传。

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `isConnected` | `boolean` | - | WebSocket 是否已连接 |
| `isLoading` | `boolean` | - | 是否正在等待 AI 回复 |
| `connectionError` | `string \| null` | `null` | 连接错误信息 |
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |
| `showAgentInfo` | `boolean` | `false` | 是否显示聊天目标信息 |
| `isEnableFile` | `boolean` | `true` | 是否启用文件上传 |
| `placeholder` | `string` | `''` | 自定义占位符 |

**Events：**

| 事件 | 参数 | 说明 |
|------|------|------|
| `send` | `(message, documents, mention?, knowledgeIds?)` | 发送消息 |
| `terminate` | - | 终止当前会话 |

### AgentAvatar

智能体头像，使用名称前 2 个字符生成。

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `agentName` | `string` | - | 智能体名称 |
| `size` | `'small' \| 'medium' \| 'large'` | `'medium'` | 尺寸 |
| `isGroup` | `boolean` | `false` | 是否为群组（amber 渐变样式） |

### MessageBubble

单条消息气泡（备用组件）。

| Prop | 类型 | 说明 |
|------|------|------|
| `message` | `HistoryMessage` | 消息对象 |
| `showToolCalls` | `boolean` | 是否展示工具调用 |
| `senderName` | `string` | 发送者名称 |
| `selected` | `boolean` | 是否选中 |

---

## Store

### useChatStore

聊天核心状态管理，负责 WebSocket 连接、消息收发、会话管理。

```typescript
import { useChatStore } from '@xyxandwxx/agent-chat'

const chatStore = useChatStore()
```

**State：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `messages` | `Record<string, HistoryMessage[]>` | 按智能体分组的消息 |
| `isConnected` | `boolean` | WebSocket 连接状态 |
| `currentAgent` | `string` | 当前智能体 |
| `sessionId` | `string` | 当前会话 ID |
| `isLoading` | `boolean` | 是否等待 AI 回复 |
| `connectionError` | `string \| null` | 连接错误信息 |
| `agents` | `Agent[]` | 当前会话的智能体列表 |
| `agentTokens` | `Record<string, number>` | 每个智能体的 token 数量 |
| `showToolCallLog` | `boolean` | 是否展示工具调用日志 |
| `hasMoreMessages` | `Record<string, boolean>` | 是否有更多消息 |
| `isLoadingMore` | `boolean` | 是否加载更多中 |

**Actions：**

| 方法 | 说明 |
|------|------|
| `connect(accessToken?)` | 连接 WebSocket 并认证 |
| `disconnect()` | 断开连接 |
| `sendMessage(content, documents?, targetAgent?, knowledgeIds?)` | 发送消息 |
| `newSession()` | 新建会话 |
| `changeSession(sessionId)` | 切换会话历史 |
| `terminateSession()` | 终止当前会话 |
| `loadMoreMessages(agent?)` | 加载更多历史消息 |
| `setOnTokenExpired(callback)` | 设置 Token 异常回调 |
| `setOnIssueBoardReply(callback)` | 设置问题看板回复回调 |

### useUserStore

用户认证状态管理，支持 Token 自动刷新。

```typescript
import { useUserStore } from '@xyxandwxx/agent-chat'

const userStore = useUserStore()
```

**State：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `user` | `User \| null` | 当前用户信息 |
| `accessToken` | `string \| null` | 访问令牌 |
| `isLoading` | `boolean` | 加载状态 |

**Computed：**

| 属性 | 说明 |
|------|------|
| `isLoggedIn` | 是否已登录 |
| `isAdmin` | 是否管理员 |
| `isTenant` | 是否租户 |

**Actions：**

| 方法 | 说明 |
|------|------|
| `login(data)` | 用户登录 |
| `tenantLogin(data)` | 租户登录 |
| `register(data)` | 用户注册 |
| `logout()` | 用户登出 |
| `refresh()` | 刷新访问令牌（使用 refreshToken 自动续期） |
| `fetchCurrentUser()` | 获取当前用户信息 |
| `initFromStorage()` | 从 localStorage 恢复登录状态 |

---

## Token 管理

### 自动刷新

`useUserStore` 的 `refresh()` 方法支持基于 `refreshToken` 的自动续期：

1. 登录成功后，`accessToken` 和 `refreshToken` 自动持久化到 localStorage
2. 调用 `refresh()` 时，使用存储的 `refreshToken` 向后端申请新的 token 对
3. 刷新成功后自动更新 localStorage 中的 token
4. 刷新失败时自动登出

### 手动 Token 管理

```typescript
import {
  setAccessToken,
  clearAccessToken,
  setRefreshToken,
  clearRefreshToken
} from '@xyxandwxx/agent-chat'

// 登录后手动设置
setAccessToken('your-access-token')
setRefreshToken('your-refresh-token')

// 登出时清除
clearAccessToken()
clearRefreshToken()
```

### Token 异常回调

```typescript
const chatStore = useChatStore()

chatStore.setOnTokenExpired((code, message) => {
  // code: 'TOKEN_EXPIRED' | 'TOKEN_INVALID' | 'TOKEN_MISSING' | 'AUTH_FAILED'
  console.error('Token 异常:', code, message)
  // 跳转登录页
  router.push('/login')
})
```

---

## 主题

所有组件支持 `dark`（默认）和 `light` 两种主题，通过 CSS 变量实现切换。

```vue
<SampleChatLayout theme="light" />
```

---

## 后端依赖

**REST API：**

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
| `POST /api/users/refresh` | 刷新 Token |

**WebSocket（JSON-RPC 2.0）：**

| 方法 | 说明 |
|------|------|
| `messageChannel/handleAuth` | 认证 |
| `messageChannel/startChannel` | 启动消息通道 |
| `messageChannel/fromWebUserMessage` | 发送用户消息 |
| `messageChannel/startNewSession` | 开始新会话 |
| `messageChannel/switchToHistory` | 切换历史会话 |
| `onWeb/terminateSession` | 终止会话 |
