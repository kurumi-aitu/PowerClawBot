# Agent Chat 模块文档

## 模块概述

`@xyxandwxx/agent-chat` 是基于 Vue 3 的聊天 UI 组件库，提供多智能体对话界面。支持 WebSocket 实时通信、流式消息展示、工具调用可视化、Turn-based 时间线布局、亮暗主题切换。作为可复用的组件库被上层应用引用，**完全依赖 `background/gateway` 作为后端服务**。

## 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| Vue | ^3.5.30 | UI 框架（Composition API + `<script setup>`） |
| TypeScript | ~5.9.3 | 类型安全 |
| Vite | ^8.0.1 | 构建工具 |
| Pinia | ^2.3.0 | 状态管理 |
| Element Plus | ^2.10.3 | UI 组件库 |
| @lucide/vue | ^1.17.0 | 图标库 |
| markdown-it | ^14.1.0 | Markdown 渲染 |
| axios | ^1.7.9 | HTTP 请求 |
| @xyxandwxx/api-gateway | ^1.0.0 | 共享 API 类型和请求（peerDependencies） |
| @xyxandwxx/transport | workspace:* | JSON-RPC WebSocket 传输层 |

## 安装

```bash
# 安装组件库
npm install @xyxandwxx/agent-chat

# 安装 peerDependencies（如果尚未安装）
npm install @xyxandwxx/api-gateway element-plus pinia vue
```

## 目录结构

```
agent-chat/
├── src/
│   ├── index.ts                 # 入口（导出组件、布局、配置）
│   ├── config.ts                # 模块配置接口 + axios 实例
│   ├── components/
│   │   ├── index.ts             # 组件导出
│   │   ├── AgentAvatar.vue      # 智能体头像组件
│   │   ├── InputArea.vue        # 消息输入区域组件
│   │   ├── MessageBubble.vue    # 单条消息气泡组件
│   │   └── MessageList.vue      # 消息列表主组件（Turn-based 时间线）
│   ├── layout/
│   │   └── AgentChatLayout.vue  # 完整聊天布局组件
│   └── stores/
│       ├── index.ts             # Store 导出
│       ├── chat.ts              # 聊天状态管理（WebSocket + 消息 + 会话）
│       └── user.ts              # 用户状态管理（认证 + Token）
├── package.json
├── tsconfig.json
├── vite.config.ts
└── dist/                        # 构建产物
```

## 导出接口

### 入口 `@xyxandwxx/agent-chat`

```typescript
// 组件
export { AgentAvatar, InputArea, MessageBubble, MessageList }

// 布局组件
export { AgentChatLayout }

// 全局配置
export { initAgentChatConfig }
export type { AgentChatConfig }
```

### 样式

```typescript
import '@xyxandwxx/agent-chat/style.css'
```

### 配置初始化

使用模块前需要初始化配置，通常在应用入口处调用：

```typescript
import { initAgentChatConfig } from '@xyxandwxx/agent-chat'

// 使用默认配置（localhost:3000）
initAgentChatConfig({})

// 完整配置示例
initAgentChatConfig({
  // API 配置
  api: {
    baseUrl: 'http://your-server:3000/api'
  },
  // WebSocket 配置
  websocket: {
    host: 'your-server',
    port: 3000,
    path: '/ws',
    reconnectDelay: 3000
  },
  // Token 存储配置（可选，使用自定义 key）
  tokenStorage: {
    accessTokenKey: 'my_access_token',
    refreshTokenKey: 'my_refresh_token',
    userInfoKey: 'my_user_info'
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

**axios 实例：**

配置初始化时会自动创建 axios 实例，包含：
- **请求拦截器**：自动从 localStorage 获取 token 并填入 `Authorization` header
- **响应拦截器**：对非 200 状态码进行 Element Plus 弹窗提示
  - 401 → 登录已过期，请重新登录
  - 403 → 没有权限访问该资源
  - 404 → 请求的资源不存在
  - 500 → 服务器内部错误
  - 其他 → 显示具体错误信息

---

## 组件详解

### AgentChatLayout

完整聊天布局组件，集成了消息列表、输入区域、智能体切换等功能。

**Props:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `theme` | `'dark' \| 'light'` | `'dark'` | 主题模式 |
| `showToolbar` | `boolean` | `true` | 是否显示顶部工具栏 |
| `showAgentTabs` | `boolean` | `true` | 是否显示智能体 Tab |

**Events:**

| 事件 | 说明 |
|------|------|
| `login` | 登录事件 |
| `logout` | 登出事件 |
| `newSession` | 新建会话事件 |

**Methods (via ref):**

| 方法 | 参数 | 说明 |
|------|------|------|
| `newSession()` | - | 新建会话 |
| `changeSession(sessionId)` | `sessionId: string` | 切换到指定会话 |

**使用示例：**

```vue
<template>
  <AgentChatLayout
    ref="chatLayoutRef"
    theme="dark"
    :show-toolbar="true"
    :show-agent-tabs="true"
    @logout="router.push('/login')"
  />
</template>

<script setup>
import { ref } from 'vue';
import { AgentChatLayout } from '@xyxandwxx/agent-chat';

const chatLayoutRef = ref();

// 新建会话
const handleNew = () => {
  chatLayoutRef.value?.newSession();
};

// 切换会话
const handleChange = (sessionId) => {
  chatLayoutRef.value?.changeSession(sessionId);
};
</script>
```

---

### MessageList

消息列表主组件，采用 Turn-based 时间线布局。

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

**主题切换:**

通过 CSS 变量实现，容器上设置 `--ml-*` 变量，`.msglist-theme-light` 类覆盖为亮色值。

**分页加载:**

滚动到顶部 50px 内自动触发 `loadMoreMessages`，通过 `hasMoreMessages` 记录是否还有更多。

---

### AgentAvatar

智能体头像组件，使用智能体名称前2个字符作为头像。

**Props:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `agentName` | `string` | - | 智能体名称（用于生成文字头像） |
| `size` | `'small' \| 'medium' \| 'large'` | `'medium'` | 尺寸 |
| `isGroup` | `boolean` | `false` | 是否为群组（使用 amber 渐变样式） |

---

### InputArea

消息输入区域组件，支持 @ 智能体选择、# 知识库引用、文件上传。

**Props:**

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `isConnected` | `boolean` | - | WebSocket 是否已连接 |
| `isLoading` | `boolean` | - | 是否正在等待 AI 回复 |
| `connectionError` | `string \| null` | `null` | 连接错误信息 |

**Events:**

| 事件 | 参数 | 说明 |
|------|------|------|
| `send` | `(message, documents, mention?, knowledgeIds?)` | 发送消息 |
| `terminate` | - | 终止当前会话 |

**功能特性:**

- **@ 智能体选择**: 输入 `@` 触发面板，支持键盘导航（上下箭头 + Enter/Tab）
- **# 知识库引用**: 输入 `#` 触发知识库选择面板，支持多选
- **文件上传**: 通过 Element Plus Upload 组件，最大 10MB，上传后附带 DocumentInfo
- **智能体绑定**: 未 @ 指定时使用用户绑定的默认智能体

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
| `connect(accessToken?)` | 连接 WebSocket 并认证 |
| `disconnect()` | 断开连接 |
| `sendMessage(content, documents?, targetAgent?, knowledgeIds?)` | 发送消息 |
| `newSession()` | 新建会话 |
| `changeSession(sessionId)` | 切换会话历史 |
| `terminateSession()` | 终止当前会话 |
| `loadMoreMessages(agent?)` | 加载更多历史消息 |

**WebSocket 事件处理:**

| 事件 | 说明 |
|------|------|
| `onWeb/assistantMessage` | 流式接收 AI 消息（带批处理优化，50ms 间隔或 10 字符刷新） |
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

**认证流程:**

1. `connect()` → 建立 WebSocket 连接
2. `authenticate(token)` → 调用 `messageChannel/handleAuth`
3. 认证成功 → 获取 `sessionId` → `loadInitialHistory()` → `startChannel()`
4. 认证失败 → 根据错误码（TOKEN_EXPIRED / TOKEN_INVALID / TOKEN_MISSING）处理

---

### useUserStore

用户认证状态管理。

**State:**

| 字段 | 类型 | 说明 |
|------|------|------|
| `user` | `User \| null` | 当前用户信息 |
| `accessToken` | `string \| null` | 访问令牌 |
| `refreshToken` | `string \| null` | 刷新令牌 |

**Computed:**

| 属性 | 说明 |
|------|------|
| `isLoggedIn` | 是否已登录 |
| `isAdmin` | 是否管理员 |
| `isTenant` | 是否租户 |

**Actions:**

| 方法 | 说明 |
|------|------|
| `login(data)` | 用户登录 |
| `tenantLogin(data)` | 租户登录 |
| `register(data)` | 用户注册 |
| `logout()` | 用户登出 |
| `refresh()` | 刷新访问令牌 |
| `fetchCurrentUser()` | 获取当前用户信息 |

**持久化:** Token 和用户信息存储在 `localStorage`，Key 可通过 `initAgentChatConfig` 配置。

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
| `onWeb/terminateSession` | 终止会话 |

---

## 共享包依赖

- `@xyxandwxx/api-gateway` — 共享类型和 API 封装（peerDependency，需要单独安装）
- `@xyxandwxx/transport` — JSON-RPC WebSocket 传输层（内部依赖）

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
