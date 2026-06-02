# Vibe Coding 模块 - 项目结构分析

## 模块概述

`@xyxandwxx/vibe-coding` 是一个基于 React 的 AI 编程助手前端模块，提供**对话式编程**体验。用户通过自然语言描述需求，AI 智能体自动生成代码，并在右侧工作区实时预览和编辑。

**核心定位**: 类似 v0.dev / bolt.new 的 AI Vibe Coding 前端，依赖 `background/gateway` 作为后端服务。

---

## 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| React | ^18.3.1 | UI 框架 |
| TypeScript | ~5.6.2 | 类型安全 |
| Vite | ^8.0.1 | 构建工具 |
| Tailwind CSS | CDN | 样式（通过 `index.html` 引入） |
| Monaco Editor | ^4.6.0 | 代码编辑器 |
| lucide-react | ^0.468.0 | 图标库 |
| axios | ^1.7.9 | HTTP 请求 |
| @xyxandwxx/api-gateway | workspace:* | 共享 API 层（类型 + 请求封装） |

---

## 目录结构

```
front/packages/vibe-coding/
├── .env                          # 环境变量（运行时配置）
├── .env.example                  # 环境变量模板
├── .gitignore
├── index.html                    # 入口 HTML（引入 Tailwind CDN）
├── package.json
├── tsconfig.json                 # TS 配置入口（引用 app + node）
├── tsconfig.app.json             # 应用 TS 配置（路径别名 @/*）
├── tsconfig.node.json            # Node/Vite TS 配置
├── vite.config.ts                # Vite 配置（端口 5174，路径别名 @）
├── dist/                         # 构建产物
└── src/
    ├── main.tsx                  # 应用入口
    ├── App.tsx                   # 根组件
    ├── index.css                 # 全局样式 + 自定义滚动条
    │
    ├── types/
    │   └── index.ts              # 本地类型定义（Message, Version）
    │
    ├── services/
    │   └── index.ts              # API 服务层（axios 实例 + 拦截器）
    │
    ├── context/
    │   └── ChatContext.tsx        # 核心状态管理（WebSocket + 消息 + 会话）
    │
    ├── assist/
    │   └── mockData.ts           # Mock 数据（代码示例、初始版本历史）
    │
    └── commonts/                 # 组件目录（注意拼写：commonts）
        ├── common/               # 通用组件
        │   ├── CodeEditor.tsx    # Monaco 代码编辑器（VS Code 风格）
        │   ├── HistoryDrawer.tsx # 版本历史抽屉
        │   ├── MessageBubble.tsx # 单条消息气泡（备用，当前未使用）
        │   ├── MockPreview.tsx   # Mock 预览组件（Todo 应用演示）
        │   └── SaveSnapshotModal.tsx  # 保存版本快照弹窗
        │
        ├── layout/
        │   └── MainLayout.tsx    # 整体左右两栏布局
        │
        └── views/
            ├── ChatPanel.tsx     # 左侧聊天面板（消息流 + 输入框）
            └── WorkspacePanel.tsx # 右侧工作区（预览 + 代码编辑）
```

---

## 架构设计

### 整体架构

```
┌──────────────────────────────────────────────────────┐
│                    vibe-coding (前端)                   │
│                                                        │
│  ┌─────────────┐    ┌──────────────────────────────┐  │
│  │  ChatPanel   │    │      WorkspacePanel          │  │
│  │  (左侧聊天)   │    │  (右侧工作区)                 │  │
│  │              │    │  ┌──────────┐ ┌───────────┐  │  │
│  │  消息流      │    │  │ 预览 Tab  │ │ 代码 Tab   │  │  │
│  │  输入框      │    │  │MockPreview│ │CodeEditor │  │  │
│  │              │    │  └──────────┘ └───────────┘  │  │
│  └──────┬──────┘    └──────────────────────────────┘  │
│         │                                              │
│  ┌──────┴──────┐                                      │
│  │ ChatContext  │  ← 全局状态（WebSocket + 消息管理）    │
│  └──────┬──────┘                                      │
│         │                                              │
│  ┌──────┴──────┐                                      │
│  │  services/   │  ← axios 实例（JWT + Token 刷新）     │
│  └──────┬──────┘                                      │
└─────────┼────────────────────────────────────────────┘
          │
    ┌─────┴─────┐
    │  HTTP/WS   │
    └─────┬─────┘
          │
┌─────────┴────────────────────────────────────────────┐
│              background/gateway (Go 后端)               │
│                                                        │
│  ┌──────────────┐  ┌──────────────────────────────┐  │
│  │  REST API     │  │      WebSocket Channel        │  │
│  │  /api/*       │  │      /ws (JSON-RPC)           │  │
│  └──────────────┘  └──────────────────────────────┘  │
└──────────────────────────────────────────────────────┘
```

### 数据流

1. **认证流程**: URL 参数 `?token=xxx` → localStorage → axios 请求拦截器自动附加 `Authorization: Bearer xxx`
2. **WebSocket 连接**: `ws://host:port/ws?token=xxx` → JSON-RPC 认证 → 消息通道启动
3. **消息发送**: 用户输入 → `messageChannel/fromWebUserMessage` (JSON-RPC) → 后端处理
4. **消息接收**: 后端推送 `onWeb/*` 通知 → ChatContext 状态更新 → UI 渲染

---

## 核心模块详解

### 1. 入口 ([main.tsx](src/main.tsx))

- 从 URL 参数读取 `token` 并持久化到 localStorage（web-ui 跳转场景）
- 清除 URL 中的 token 参数避免敏感信息残留
- 初始化顺序: `index.css` → `services`（axios 实例注入） → `App`

### 2. 服务层 ([services/index.ts](src/services/index.ts))

- 创建 axios 实例，baseURL 读取 `VITE_API_BASE_URL` 环境变量
- **请求拦截器**: 自动从 localStorage 读取 token 附加到请求头
- **响应拦截器**: 401 时自动尝试 refresh token 刷新
- 通过 `setApiInstance(api)` 注入到 `@xyxandwxx/api-gateway`，使所有共享 API 调用使用同一实例
- 重新导出 `usersApi`, `messagesApi`, `agentsApi`, `sessionApi` 等

### 3. 状态管理 ([context/ChatContext.tsx](src/context/ChatContext.tsx))

这是模块的**核心文件**（约 1100 行），管理所有业务状态：

**状态字段**:
- `messages`: 按 agent 分组的消息记录 `Record<string, HistoryMessage[]>`
- `isConnected` / `isLoading`: WebSocket 连接和加载状态
- `currentAgent`: 当前活跃的智能体名称
- `sessionId`: 当前会话 ID
- `agents`: 智能体列表
- `sessionOverview`: 会话概览数据
- `agentTokens`: 各智能体的 token 用量

**WebSocket 通信**:
- 使用 `@xyxandwxx/transport` 的 `WebSocketTransport` 进行 JSON-RPC 通信
- 注册的 RPC 方法:
  - `messageChannel/handleAuth` — 认证
  - `messageChannel/startChannel` — 启动消息通道
  - `messageChannel/fromWebUserMessage` — 发送用户消息
  - `messageChannel/startNewSession` — 新建会话
  - `messageChannel/switchToHistory` — 切换历史会话
  - `onWeb/terminateSession` — 终止会话

**接收的事件通知**:
| 事件 | 说明 |
|------|------|
| `onWeb/userMessage` | 用户消息回显 |
| `onWeb/assistantMessage` | AI 流式回复（支持批处理优化） |
| `onWeb/askAgentMessage` | 智能体间消息 |
| `onWeb/askUserMessage` | 智能体询问用户 |
| `onWeb/userAnswer` | 用户回答 |
| `onWeb/error` | 错误消息 |
| `onWeb/done` | 所有响应完成 |
| `onWeb/agentDone` | 特定智能体完成 |
| `onWeb/toolCallBefore` | 工具调用开始 |
| `onWeb/toolCallSuccess` | 工具调用成功 |
| `onWeb/toolCallFailed` | 工具调用失败 |
| `onWeb/updateAgentTokens` | Token 用量更新 |

**流式消息优化**: 使用批处理机制（16ms 间隔 / 5 字符阈值）减少 React 渲染次数。

### 4. 布局 ([commonts/layout/MainLayout.tsx](src/commonts/layout/MainLayout.tsx))

- 左右两栏布局：左侧聊天面板（400-450px，可折叠）+ 右侧工作区
- 管理版本历史状态（`versions`），支持保存/恢复版本快照
- 暗色主题：`bg-[#0E1117]`

### 5. 聊天面板 ([commonts/views/ChatPanel.tsx](src/commonts/views/ChatPanel.tsx))

**消息聚合**: 将扁平消息列表聚合为「对话回合 (Turn)」结构：
- `userMsg`: 用户提问
- `internalSteps`: 内部步骤（智能体间通信、推理、工具调用）
- `finalContent`: 最终回复内容

**UI 特色**:
- 时间线式展示，区分主智能体和子智能体的步骤
- 工具调用有专属样式（`runAgent` 紫色、`readFile` 蓝色、`writeFile` 绿色、`loadSkill` 琥珀色）
- 流式输出光标动画
- 智能体思考过程可折叠展示

### 6. 工作区面板 ([commonts/views/WorkspacePanel.tsx](src/commonts/views/WorkspacePanel.tsx))

- **预览 Tab**: 模拟浏览器窗口（桌面/移动端切换），当前使用 MockPreview
- **代码 Tab**: Monaco Editor 代码编辑器（VS Code 风格界面）
- 版本快照功能：保存/恢复代码历史
- 工具栏：折叠侧边栏、设备切换、保存快照、历史版本、新窗口打开、全屏

### 7. 通用组件

| 组件 | 文件 | 说明 |
|------|------|------|
| CodeEditor | [CodeEditor.tsx](src/commonts/common/CodeEditor.tsx) | VS Code 风格 Monaco 编辑器，含活动栏、资源管理器、Tab 栏、面包屑、状态栏 |
| HistoryDrawer | [HistoryDrawer.tsx](src/commonts/common/HistoryDrawer.tsx) | 右侧滑出版本历史抽屉，Timeline 样式 |
| SaveSnapshotModal | [SaveSnapshotModal.tsx](src/commonts/common/SaveSnapshotModal.tsx) | 保存版本快照的 Modal 弹窗 |
| MockPreview | [MockPreview.tsx](src/commonts/common/MockPreview.tsx) | Mock Todo 应用预览（演示用） |
| MessageBubble | [MessageBubble.tsx](src/commonts/common/MessageBubble.tsx) | 单条消息气泡（当前未在主流程使用） |

---

## 后端依赖关系

### 依赖的后端服务: `background/gateway`

vibe-coding 模块**完全依赖** gateway 服务，通过两种协议通信：

#### REST API 端点

| 方法 | 路径 | 用途 | 对应前端调用 |
|------|------|------|-------------|
| POST | `/api/users/login` | 用户登录 | `usersApi.login()` |
| POST | `/api/users/refresh` | 刷新 Token | 拦截器自动调用 |
| GET | `/api/users/me` | 获取当前用户 | `usersApi.getCurrentUser()` |
| GET | `/api/messages/:sessionId` | 获取会话消息（分页） | `messagesApi.getMessages()` |
| GET | `/api/messages/:sessionId/overview` | 获取会话概览 | `messagesApi.getSessionOverview()` |
| GET | `/api/messages/history/sessions` | 获取历史会话列表 | `messagesApi.getHistorySessions()` |
| DELETE | `/api/messages/:sessionId/:messageId` | 删除消息 | `messagesApi.deleteMessage()` |

#### WebSocket 端点

| 端点 | 协议 | 说明 |
|------|------|------|
| `ws://host:port/ws?token=xxx` | JSON-RPC 2.0 | 实时消息通道 |

**JSON-RPC 请求方法** (前端 → 后端):
- `messageChannel/handleAuth` — 认证
- `messageChannel/startChannel` — 启动消息通道
- `messageChannel/fromWebUserMessage` — 发送用户消息
- `messageChannel/startNewSession` — 新建会话
- `messageChannel/switchToHistory` — 切换历史会话
- `onWeb/terminateSession` — 终止当前会话

**JSON-RPC 通知方法** (后端 → 前端):
- `onWeb/userMessage` — 用户消息回显
- `onWeb/assistantMessage` — AI 流式回复
- `onWeb/askAgentMessage` — 智能体间通信
- `onWeb/askUserMessage` — 智能体询问用户
- `onWeb/userAnswer` — 用户回答
- `onWeb/error` — 错误
- `onWeb/done` — 全部完成
- `onWeb/agentDone` — 单个智能体完成
- `onWeb/toolCallBefore` / `onWeb/toolCallSuccess` / `onWeb/toolCallFailed` — 工具调用生命周期
- `onWeb/updateAgentTokens` — Token 用量更新

---

## 共享包依赖

### `@xyxandwxx/api-gateway`

vibe-coding 通过此共享包获取：

**类型定义**:
- `HistoryMessage` — 历史消息结构（含 role、content、toolCalls、documents 等）
- `Agent` — 智能体信息
- `SessionOverview` — 会话概览
- `MessageRole` — 消息角色枚举（User、Assistant、Error、AskAgent、AskUser 等）
- `RunAgentType` — 智能体运行类型（Agent / Group）
- `DocumentInfo` — 文件附件信息
- 各种事件数据类型（`AssistantMessageEventData`、`ToolCallBeforeEventData` 等）

**API 函数**:
- `usersApi` — 用户相关 API
- `messagesApi` — 消息相关 API
- `agentsApi` — 智能体相关 API
- `sessionApi` — 会话相关 API

**工具函数**:
- `setApiInstance` / `getApiInstance` — axios 实例注入/获取
- `getWebSocketConfig` — WebSocket 配置

### `@xyxandwxx/transport`

- `WebSocketTransport` — JSON-RPC WebSocket 传输层（在 ChatContext 中使用）

---

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `VITE_API_BASE_URL` | `http://localhost:3000/api` | REST API 基础 URL |
| `VITE_WS_BASE_URL` | `ws://localhost:3000/ws` | WebSocket 基础 URL |
| `VITE_PREVIEW_URL` | `#` | 预览窗口打开地址 |

---

## 开发命令

```bash
# 安装依赖（从 monorepo 根目录）
cd front && pnpm install

# 开发模式（端口 5174）
cd front/packages/vibe-coding && pnpm dev

# 构建
pnpm build

# 预览构建产物
pnpm preview
```

---

## 当前状态与 TODO

### 已实现
- [x] 左右两栏布局（聊天 + 工作区）
- [x] WebSocket 实时通信（认证、消息收发、流式输出）
- [x] 多智能体消息展示（时间线式，区分主/子智能体）
- [x] 工具调用可视化（runAgent、readFile、writeFile、loadSkill 等）
- [x] 会话管理（新建、切换、终止）
- [x] 消息分页加载
- [x] Monaco 代码编辑器（VS Code 风格）
- [x] 版本快照（保存/恢复）
- [x] JWT 认证 + Token 自动刷新

### Mock / 待实现
- [ ] 预览区目前使用 MockPreview（静态 Todo 应用），尚未接入真实代码沙箱
- [ ] MessageBubble 组件已实现但未在主流程使用
- [ ] 文件上传功能（Paperclip 按钮已有 UI，未接逻辑）
- [ ] 代码实际执行/热预览
