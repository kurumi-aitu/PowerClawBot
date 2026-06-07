# Coding Agent 模块

## 模块简介

Coding Agent 是一个基于 Vue 3 的 AI 编程助手前端模块，提供对话式编程体验。

## 技术栈

- **框架**: Vue 3 + TypeScript（Composition API / `<script setup>`）
- **UI 组件库**: Element Plus
- **状态管理**: Pinia（复用 agent-chat 的 `useChatStore` / `useUserStore`）
- **构建工具**: Vite
- **聊天组件**: `@xyxandwxx/agent-chat`（TimelineChatLayout）
- **API 层**: `@xyxandwxx/api-gateway`

## 项目结构

```
src/
├── main.ts                          # 入口：Pinia + Element Plus + agent-chat 配置初始化
├── App.vue                          # 根组件（登录状态路由）
├── style.css                        # 全局样式（滚动条等）
├── views/
│   ├── LoginPage.vue                # 登录页面
│   └── MainLayout.vue               # 主布局（聊天面板）
└── components/
    └── ChatPanel.vue                # 聊天面板（包装 TimelineChatLayout）
```

## 核心功能

| 功能 | 说明 |
|------|------|
| **用户登录** | 调用 `useUserStore().login()` 进行认证，token 失效自动回到登录页 |
| **AI 对话** | 通过 `TimelineChatLayout` 组件实现，支持流式输出、工具调用可视化、思考过程展示 |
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
| `axios` | HTTP 客户端 |
