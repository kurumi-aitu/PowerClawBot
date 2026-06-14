# Coding Agent 模块

## 模块简介

> Coding Agent 是一个基于 Vue 3 的 AI 编程助手前端模块，提供对话式编程体验。
> 当前的后端是 `coding_agent_gateway` 模块

## 技术栈

- **框架**: Vue 3 + TypeScript（Composition API / `<script setup>`）
- **UI 组件库**: Element Plus
- **状态管理**: Pinia（本地 stores + 复用 agent-chat 的 `useChatStore` / `useUserStore`）
- **路由**: Vue Router 4
- **构建工具**: Vite
- **聊天组件**: `@xyxandwxx/agent-chat`（TimelineChatLayout）
- **API 层**: `@xyxandwxx/api-gateway`

## 项目结构

```
src/
├── main.ts                          # 入口：Pinia + Element Plus + agent-chat 配置初始化
├── App.vue                          # 根组件（登录状态路由）
├── style.css                        # 全局样式（滚动条等）
├── api/
│   └── codingAgent.ts               # Coding Agent API 封装
├── router/
│   └── index.ts                     # 路由配置（Vue Router）
├── stores/
│   ├── workspace.ts                 # 工作空间状态管理
│   ├── dashboard.ts                 # 仪表盘状态管理（统计数据、项目列表）
│   └── project.ts                   # 项目详情状态管理（项目信息、应用列表）
├── views/
│   ├── LoginPage.vue                # 登录页面
│   ├── AppLayout.vue                # 应用布局（侧边栏 + 内容区）
│   ├── DashboardPage.vue            # 仪表盘页面（统计卡片、项目列表）
│   ├── ProjectDetailPage.vue        # 项目详情页面（应用列表、操作）
│   ├── TemplatePage.vue             # 模板管理页面
│   └── MainLayout.vue               # 聊天主布局（左右两栏）
└── components/
    ├── ActivityList.vue             # 最近活动列表
    ├── AppHeader.vue                # 应用头部导航
    ├── ApplicationCard.vue          # 应用卡片组件
    ├── ChatPanel.vue                # 左侧聊天面板（包装 TimelineChatLayout）
    ├── CreateApplicationDialog.vue  # 创建应用对话框
    ├── CreateProjectDialog.vue      # 创建项目对话框
    ├── HistoryDrawer.vue            # 版本历史抽屉
    ├── ProjectCard.vue              # 项目卡片组件
    ├── SaveSnapshotModal.vue        # 保存快照弹窗
    ├── StatsCard.vue                # 统计卡片组件
    ├── TemplateSelector.vue         # 模板选择/初始化状态组件
    ├── TemplateUpload.vue           # 模板上传组件
    └── WorkspacePanel.vue           # 右侧工作区（预览 + 工具栏）
```

## 核心功能

| 功能 | 说明 |
|------|------|
| **用户登录** | 调用 `useUserStore().login()` 进行认证，token 失效自动回到登录页 |
| **仪表盘** | 展示统计数据（Token 用量、项目数、应用数）和项目列表，支持快速操作 |
| **项目管理** | 创建/删除项目，查看项目详情，管理项目下的应用 |
| **应用管理** | 在项目下创建/删除应用，每个应用对应一个独立会话 |
| **AI 对话** | 通过 `TimelineChatLayout` 组件实现，支持流式输出、工具调用可视化、思考过程展示 |
| **实时预览** | iframe 嵌入预览 URL，支持桌面/移动端视图切换 |
| **版本快照** | 保存/恢复版本快照，Timeline 样式的历史记录 |
| **WebSocket 通信** | 复用 agent-chat 的 WebSocketTransport，支持自动重连 |
| **模板管理** | 上传项目模板，新建会话时自动初始化工作空间（解压模板 + 安装依赖） |
| **工作空间初始化** | 异步任务执行模板解压和依赖安装，实时状态反馈（SSE 流式进度） |

## 状态管理

本模块包含三个独立的 store：

- **useWorkspaceStore** (`workspace.ts`): 工作空间状态管理，包括会话初始化、模板初始化状态检查、SSE 初始化进度
- **useDashboardStore** (`dashboard.ts`): 仪表盘状态管理，包括统计数据加载、项目列表管理
- **useProjectStore** (`project.ts`): 项目详情状态管理，包括项目信息、应用列表的 CRUD 操作

同时复用 `@xyxandwxx/agent-chat` 提供的：

- **useChatStore**: 消息管理、WebSocket 连接、会话管理、工具调用状态
- **useUserStore**: 用户认证、Token 管理、登录/登出

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `VITE_API_BASE_URL` | Coding Agent API 基础 URL（coding_agent_gateway:3001） | `http://localhost:3001/api` |
| `VITE_GATEWAY_API_URL` | 主 Gateway API 基础 URL（agent-chat 对接，:3000） | `/gateway/api` |
| `VITE_WS_HOST` | WebSocket 主机 | 当前页面 hostname |
| `VITE_WS_PORT` | WebSocket 端口 | 当前页面端口 |
| `VITE_WS_PATH` | WebSocket 路径 | `/ws` |
| `VITE_PREVIEW_URL` | 预览页面 URL | 空（需配置） |
| `VITE_WORKSPACE_PATH` | 工作目录路径（快照/历史功能依赖） | 空（需配置） |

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
| `vue-router` | 路由管理 |
| `axios` | HTTP 客户端 |
