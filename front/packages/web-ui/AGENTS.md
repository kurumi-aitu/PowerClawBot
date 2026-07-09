# Web UI

## 概述

`web-ui` 是 Power Claw Bot 的 Web 管理界面，基于 Vue 3 + Element Plus 构建，提供智能体、技能、工具、模型等配置管理功能。

## 技术栈

- Vue 3 + TypeScript
- Element Plus（UI 组件库）
- Pinia（状态管理）
- Vue Router（路由）
- Vue I18n（国际化）
- Vite（构建工具）

## 目录结构

```
web-ui/
├── src/
│   ├── main.ts                 # 入口文件
│   ├── App.vue                 # 根组件
│   ├── router/
│   │   └── index.ts            # 路由配置
│   ├── stores/
│   │   ├── index.ts            # Store 导出
│   │   └── theme.ts            # 主题 Store
│   ├── views/
│   │   ├── Login/              # 登录页
│   │   ├── Register/           # 注册页（已禁用）
│   │   ├── Chat/               # 聊天页
│   │   ├── Dashboard/          # 全局使用概览
│   │   ├── Agents/             # 智能体管理
│   │   ├── AgentGroups/        # 智能体组编排
│   │   ├── Skills/             # 技能管理
│   │   ├── Tools/              # 工具管理
│   │   ├── Models/             # AI模型配置
│   │   ├── Knowledge/          # 知识库
│   │   ├── JobTimeline/        # 任务列表
│   │   ├── LogsView/           # 日志管理
│   │   ├── UserAgentMapping/   # 用户Agent匹配（管理员）
│   │   ├── Settings/           # 设置
│   │   └── Workspace/          # 工作目录（已移至聊天侧边栏）
│   ├── components/
│   │   ├── AgentIcon.vue       # 智能体图标
│   │   ├── ConfigCard.vue      # 配置卡片
│   │   └── MarkdownEditor.vue  # Markdown 编辑器
│   ├── layouts/
│   │   └── MainLayout.vue      # 主布局
│   ├── locales/
│   │   ├── zh-CN.ts            # 中文语言包
│   │   └── en-US.ts            # 英文语言包
│   ├── config/
│   │   └── index.ts            # 配置
│   └── api/
│       └── index.ts            # API 配置
├── package.json
├── vite.config.ts
└── tsconfig.json
```

## 路由配置

| 路径 | 名称 | 说明 | 权限 |
|------|------|------|------|
| `/login` | Login | 登录页 | 无需认证 |
| ~~`/register`~~ | ~~Register~~ | ~~注册页（已禁用）~~ | - |
| `/` | - | 重定向到 `/chat` | 需要认证 |
| `/chat` | Chat | 聊天页面 | 需要认证 |
| `/dashboard` | Dashboard | 全局使用概览 | 需要认证 |
| `/agents` | Agents | 智能体管理 | 需要认证 |
| `/agent-groups` | AgentGroups | 智能体组编排 | 需要认证 |
| `/skills` | Skills | 技能管理 | 需要认证 |
| `/tools` | Tools | 工具管理 | 需要认证 |
| `/models` | Models | AI模型配置 | 需要认证 |
| `/jobs` | JobTimeline | 任务列表 | 需要认证 |
| `/logs` | Logs | 日志管理 | 需要认证 |
| `/knowledge` | Knowledge | 知识库 | 需要认证 |
| `/user-agent-mapping` | UserAgentMapping | 用户Agent匹配 | 需要认证 + 管理员 |
| `/settings` | Settings | 设置 | 需要认证 |

> 修改密码功能位于右上角头像下拉菜单中

### 路由守卫

- 未登录用户访问需要认证的页面 → 重定向到 `/login`
- 非管理员访问需要管理员权限的页面 → 提示错误并重定向
- 已登录用户访问登录/注册页 → 重定向到首页

## 依赖模块

| 模块 | 说明 |
|------|------|
| `@xyxandwxx/agent-chat` | Agent Chat 组件库，提供聊天功能和 Store |
| `@xyxandwxx/api-gateway` | 共享 API 类型和函数 |

## Store

从 `@xyxandwxx/agent-chat` 导出：
- `useUserStore` - 用户状态管理
- `useChatStore` - 聊天状态管理

本地定义：
- `useThemeStore` - 主题状态管理

## 国际化

使用 `vue-i18n` 支持多语言：
- `zh-CN` - 中文（默认）
- `en-US` - 英文

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `VITE_API_BASE_URL` | API 基础地址 | `http://{hostname}:3000/api` |
| `VITE_WS_HOST` | WebSocket 主机 | `window.location.hostname` |
| `VITE_WS_PORT` | WebSocket 端口（开发环境） | `3000` |
| `VITE_WS_PATH` | WebSocket 路径 | `ws` |

## 开发命令

```bash
# 安装依赖
pnpm install

# 启动开发服务器
pnpm dev

# 构建生产版本
pnpm build

# 预览生产构建
pnpm preview
```

## 页面功能说明

### 聊天页面（Chat）
- 多智能体对话
- WebSocket 实时通信
- 工作目录侧边栏（Workspace）

### 智能体管理（Agents）
- 创建、编辑、删除智能体
- 配置智能体参数

### 技能管理（Skills）
- 管理技能配置
- 技能与智能体关联

### 工具管理（Tools）
- MCP 工具管理
- 工具测试

### AI模型配置（Models）
- 模型提供商配置
- 模型参数设置

### 知识库（Knowledge）
- 知识库管理
- 知识检索配置
