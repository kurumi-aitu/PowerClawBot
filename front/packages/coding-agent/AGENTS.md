# Coding Agent 模块

## 模块简介

Coding Agent 是一个基于 Vue 3 的 AI 编程助手前端模块，提供对话式编程 + 代码编辑 + 实时预览的一体化开发体验。

## 技术栈

- **框架**: Vue 3 + TypeScript（Composition API / `<script setup>`）
- **UI 组件库**: Element Plus
- **状态管理**: Pinia（复用 agent-chat 的 `useChatStore` / `useUserStore`）
- **代码编辑器**: monaco-editor-vue3（Vue 3 封装）
- **构建工具**: Vite
- **聊天组件**: `@xyxandwxx/agent-chat`（TimelineChatLayout）
- **API 层**: `@xyxandwxx/api-gateway`

## 项目结构

```
src/
├── main.ts                          # 入口：Pinia + Element Plus + agent-chat 配置初始化
├── App.vue                          # 根组件
├── style.css                        # 全局样式（滚动条等）
├── views/
│   └── MainLayout.vue               # 主布局：左右两栏（聊天 + 工作区）
├── components/
│   ├── ChatPanel.vue                # 左侧聊天面板（包装 TimelineChatLayout）
│   ├── WorkspacePanel.vue           # 右侧工作区（预览 + 代码编辑 + 历史 + 保存）
│   ├── CodeEditor.vue               # Monaco 代码编辑器（VS Code 风格）
│   ├── HistoryDrawer.vue            # 版本历史抽屉
│   └── SaveSnapshotModal.vue        # 保存快照弹窗
└── assets/
```

## 核心功能

| 功能 | 说明 |
|------|------|
| **AI 对话** | 通过 `TimelineChatLayout` 组件实现，支持流式输出、工具调用可视化、思考过程展示 |
| **代码编辑** | Monaco Editor 集成，VS Code 风格界面（活动栏 + 侧边栏 + 编辑器 + 状态栏） |
| **实时预览** | iframe 嵌入预览 URL，支持桌面/移动端视图切换 |
| **版本快照** | 保存/恢复代码版本，Timeline 样式的历史记录 |
| **WebSocket 通信** | 复用 agent-chat 的 WebSocketTransport，支持自动重连 |

## 状态管理

本模块不包含独立的 store，完全复用 `@xyxandwxx/agent-chat` 提供的：

- **useChatStore**: 消息管理、WebSocket 连接、会话管理、工具调用状态
- **useUserStore**: 用户认证、Token 管理、登录/登出

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `VITE_API_BASE_URL` | REST API 基础 URL | `http://localhost:3000/api` |
| `VITE_WS_HOST` | WebSocket 主机 | `localhost` |
| `VITE_WS_PORT` | WebSocket 端口 | `3000` |
| `VITE_WS_PATH` | WebSocket 路径 | `/ws` |
| `VITE_PREVIEW_URL` | 预览页面 URL | 空（需配置） |

## 开发命令

```bash
# 安装依赖
pnpm install

# 启动开发服务器（默认端口 5174）
pnpm dev

# 构建
pnpm build

# 预览构建结果
pnpm preview
```

## 依赖关系

| 依赖 | 说明 |
|------|------|
| `@xyxandwxx/agent-chat` | 聊天 UI 组件库（TimelineChatLayout、stores） |
| `@xyxandwxx/api-gateway` | 共享 API 类型和请求封装 |
| `element-plus` | UI 组件库 |
| `pinia` | 状态管理 |
| `monaco-editor-vue3` | 代码编辑器（Vue 3 封装） |
| `axios` | HTTP 客户端 |
