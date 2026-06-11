# Power Claw Bot 项目规范

## 基本规范

- **必须使用中文注释**
- **必须使用中文回复**
- 每次操作完不需要生成说明文档，除非用户要求生成

---

## 项目结构

```
power-claw-bot/
├── background/          # Go 后端服务
├── front/               # 前端项目（pnpm monorepo）
│   └── packages/
│       ├── api-gateway/ # 共享 API 类型和函数（TypeScript）
│       ├── web-ui/      # Web 管理界面（Vue 3 + Element Plus）
│       ├── agent-chat/  # Agent Chat UI 组件库（Vue 3）
│       ├── vibe-coding/ # Vibe Coding 模块（React AI 编程助手）
│       └── test/        # 测试/示例项目
├── scripts/             # 构建和部署脚本
└── publish/             # 发布配置
```

---

## 模块说明

| 模块                  | 说明                                                                                                    | AGENTS.md                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **background**  | Go 后端服务，基于 ore 依赖注入 + gin 网关，提供 AI 模型调用、消息执行、RAG 知识检索、MCP 工具协议等能力 | [background/AGENTS.md](background/AGENTS.md)                                 |
| **api-gateway** | 前后端共享的 TypeScript 包，定义 API 请求封装、类型定义和枚举                                           | —                                                                        |
| **web-ui**      | Vue 3 + Element Plus 管理界面，提供配置管理、智能体/技能/工具的可视化操作                               | [front/packages/web-ui/AGENTS.md](front/packages/web-ui/AGENTS.md)             |
| **agent-chat**  | Vue 3 聊天 UI 组件库，支持多智能体对话、WebSocket 实时通信、工具调用可视化                              | [front/packages/agent-chat/AGENTS.md](front/packages/agent-chat/AGENTS.md)   |
| **vibe-coding** | React 18 AI 编程助手前端，对话式编程 + Monaco 编辑器 + 实时预览                                         | [front/packages/vibe-coding/AGENTS.md](front/packages/vibe-coding/AGENTS.md) |
| **coding-agent** | Vue 3 AI 编程助手前端，对话式编程 + Monaco 编辑器 + 实时预览（Vue 版）                                | [front/packages/coding-agent/AGENTS.md](front/packages/coding-agent/AGENTS.md) |
| **coding_agent_gateway** | Go 后端网关，为 coding-agent 提供会话管理、消息发送、心跳保活、快照和提交历史 | [background/coding_agent_gateway/AGENTS.md](background/coding_agent_gateway/AGENTS.md) |
| **hookers** | Go 插件钩子系统，支持 WASM/Go 原生插件，提供会话消息拦截和处理能力 | — |
| └ **token_usage** | Go 插件，用于与租户平台交互，提供用户登录信息获取、租户余额查询、用量消耗提交等功能 | [hookers/token_usage/AGENTS.md](hookers/token_usage/AGENTS.md) |

---

## 技术栈

### 后端（Go）

- Go 1.25.0 / gin / ore 依赖注入 / gorilla/websocket / MongoDB / OpenAI API 兼容 / MCP SDK

### 前端

- **Web UI**: Vue 3 + TypeScript + Element Plus + Pinia
- **Vibe Coding**: React 18 + TypeScript + Tailwind CSS + Monaco Editor
- **Agent Chat**: Vue 3 + TypeScript + Pinia + Element Plus
- **Coding Agent**: Vue 3 + TypeScript + Pinia + Element Plus + Monaco Editor
- **共享包**: `@xyxandwxx/api-gateway`（类型 + API）、`@xyxandwxx/transport`（WebSocket 传输层）
- **构建工具**: Vite

---

## 代码风格规范

### Go 后端

```go
// 1. 中文注释：所有注释必须使用中文
// RegisterAgentRoutes 注册智能体相关路由
func RegisterAgentRoutes(router *gin.RouterGroup, logger interfaces.ILogger) { ... }

// 2. 接口定义在 common/interfaces/ 中，通过 ore 容器获取
func getAgentManager() interfaces.IAgentManager {
    return serverids.GetAgentManager()
}

// 3. 统一响应格式
c.JSON(http.StatusOK, gin.H{ "success": true, "data": data })
```

### TypeScript 前端

```typescript
// 1. 中文注释
// 加载配置数据
const loadConfig = async () => { ... }

// 2. 接口定义在 api-gateway/src/types/ 中
// 3. Web UI 使用 Vue 3 Composition API（<script setup lang="ts">）
```

---

## 关键约定

- **依赖注入**: 后端通过 `common/interfaces/` 定义接口，`serverIds.GetXxx()` 从 ore 容器获取实例
- **类型共享**: 前后端共享类型在 `@xyxandwxx/api-gateway/types`，API 封装在 `@xyxandwxx/api-gateway/api`
- **配置管理**: 后端在 `background/common/config/`，前端通过 `configApi.get()` / `configApi.save()`
- **国际化**: Web UI 使用 `vue-i18n`，所有用户可见文本必须用 i18n key
- **错误处理**: 统一 `{ success: false, error: "..." }` 格式

---

## API 路由

| 路由                | 用途     | 路由               | 用途     |
| ------------------- | -------- | ------------------ | -------- |
| `/api/agents`     | 智能体   | `/api/skills`    | 技能     |
| `/api/tools`      | 工具     | `/api/models`    | 模型     |
| `/api/config`     | 配置     | `/api/session`   | 会话     |
| `/api/users`      | 用户     | `/api/knowledge` | 知识库   |
| `/api/knowledges` | 知识库组 | `/api/mcps`      | MCP 服务 |
| `/api/messages`   | 消息历史 | `/api/tasks`     | 定时任务 |
| `/api/upload`     | 文件上传 | `/api/workspace` | 工作空间 |
| `/api/issues`     | 问题看板 | `/api/logs`      | 日志查询 |

---

## 各模块 AGENTS.md

| 模块        | 详细文档路径                                                              |
| ----------- | ------------------------------------------------------------------------- |
| background  | [background/AGENTS.md](background/AGENTS.md)                                 |
| web-ui      | [front/packages/web-ui/AGENTS.md](front/packages/web-ui/AGENTS.md)             |
| agent-chat  | [front/packages/agent-chat/AGENTS.md](front/packages/agent-chat/AGENTS.md)   |
| vibe-coding | [front/packages/vibe-coding/AGENTS.md](front/packages/vibe-coding/AGENTS.md) |
| coding-agent | [front/packages/coding-agent/AGENTS.md](front/packages/coding-agent/AGENTS.md) |
| coding_agent_gateway | [background/coding_agent_gateway/AGENTS.md](background/coding_agent_gateway/AGENTS.md) |
