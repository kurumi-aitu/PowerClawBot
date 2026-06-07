# Background 后端服务

## 概述

`background` 是 Power Claw Bot 的 Go 后端服务，采用模块化架构设计。核心是基于 `ore` 依赖注入容器管理所有服务，通过 `gateway` 模块提供 HTTP/WebSocket 网关服务。

## 模块架构

```
background/
├── gateway/              # HTTP 网关入口（gin 框架）
├── common/               # 公共模块（接口定义、消息类型、配置结构体）
├── ai/                   # AI 模型调用、智能体/技能/工具管理
│   ├── inner_tools/      #   内置工具库
│   │   └── files/        #     文件操作工具（read/write/grep/glob/editor）
│   └── messages/openai/  #   OpenAI 消息处理
├── execute/              # 消息执行引擎（消息中间件、运行器、消息总线）
├── prompt/               # 提示词工作流管理
│   ├── workflow/          #   工作流上下文
│   └── prompt_utils/     #   工具函数
├── memory/               # 记忆系统（上下文自动压缩）
│   └── utils/            #   文件/Token/向量工具
├── rag/                  # RAG 知识检索模块
├── embed/                # 文本嵌入向量模块
├── mcps/                 # MCP 工具协议客户端
│   └── clients/          #   多种传输方式客户端
├── tasks/                # 定时任务调度
├── env/                  # 环境变量管理（Node.js/Python 进程）
├── logger/               # 日志实现
├── impls/                # 接口实现（配置等）
├── jsonrpc_transport/    # JSON-RPC WebSocket 传输层
├── node-manager/         # Node.js 进程管理
├── python-manager/       # Python 进程管理（uv 包管理器）
├── docs/                 # 文档（API、迁移指南、PRD 等）
└── go.work               # Go workspace 配置
```

---

## 启动流程

入口文件：`gateway/main.go`

1. **注册服务** (`inject.go` — `registerServices()`) — 按依赖顺序将所有接口实现注入 ore 容器
2. **初始化模块** (`initializer.go` — `initializeModules()`) — 加载工具、智能体、技能、用户、知识库等资源
3. **创建网关服务器** (`server.go`) — 初始化 Gin 引擎、WebSocket、中间件、静态文件服务
4. **注册路由** (`routes/index.go`) — API 路由挂载到 `/api` 前缀
5. **启动服务器** — 监听 HTTP/WebSocket 请求
6. **优雅关闭** — 监听 SIGINT/SIGTERM 信号

### 服务注册顺序（有依赖关系）

```
impls (IPowerClawConfig)
  → logger (ILogger，依赖配置获取 rootDir)
  → env (IProcessEnvManager)
  → memory (IAgentMemorySystem)
  → ai (IModel, IAgentManager, ISkillManager, IToolsManager)
  → rag (IKnowledgeManager)
  → embed (ITextEmbedding)
  → prompt/workflow (IWorkflowPromptContextManager 等)
  → execute (IMessageOrientedMiddleware, IMessageRunner, IMessageBusManager)
  → tasks (ITaskManager)
  → managers (IUserManager, IPageRouterManager)
```

---

## 模块说明

### common — 公共模块

定义所有核心接口和数据结构，是其他模块的依赖基础。

#### interfaces/ — 核心接口

| 文件 | 接口 | 用途 |
|------|------|------|
| `agent.go` | `IAgentManager` | 智能体 CRUD、组管理、启用/禁用 |
| `agent_memory.go` | `IAgentMemorySystem` | 智能体记忆系统 |
| `agent_runtime.go` | `ISessionRuntime` | 会话运行时（运行智能体、终止会话） |
| `agent_system_event.go` | `IAgentSystemEventHooker` | 智能体系统事件钩子 |
| `auth.go` | `IJwtPayload`, `ITokenResponse` | JWT 认证类型别名 |
| `command.go` | `IHandleCommandMessage` | 命令消息处理 |
| `database.go` | `IDataBase` | 数据库 CRUD 接口 |
| `database_option.go` | — | 数据库配置选项 |
| `data_types.go` | — | 数据类型定义 |
| `ilogger.go` | `ILogger` | 日志接口（Debug/Info/Warn/Error） |
| `input_scheme.go` | — | 工具输入参数 Schema 定义 |
| `knowledge.go` | `IKnowledgeManager` | 知识库查询和组管理 |
| `message_bus.go` | `IMessageBusManager` | 问题看板消息总线（发布/订阅） |
| `message_channel.go` | `IMessageChannel` | 消息通道（WebSocket 等） |
| `message_middleware.go` | `IMessageOrientedMiddleware` | 消息中间件（通道注册、会话管理） |
| `message_runner.go` | `IMessageRunner` | 消息引擎运行器 |
| `message_session.go` | `IMessageSession` | 消息会话定义（多种消息来源类型） |
| `model.go` | `IModel` | AI 模型接口（Chat/Abort） |
| `page_router.go` | `IPageRouterManager` | 自定义页面路由管理 |
| `power_claw_config.go` | `IPowerClawConfig` | 应用配置（端口、模型、RAG、CORS 等） |
| `process_env.go` | `IProcessEnvManager` | 进程环境变量管理 |
| `skill.go` | `ISkillManager`, `ISkillLoader` | 技能管理和资源加载 |
| `task.go` | `ITaskManager` | 定时任务管理（普通/Cron） |
| `text_embedding.go` | `ITextEmbedding` | 文本嵌入向量接口 |
| `tools.go` | `IToolsManager`, `IToolsLibrary`, `IMcpToolsLibrary` | 工具管理和 MCP 工具库 |
| `user.go` | `IUserManager` | 用户 CRUD、密码验证 |
| `workflow_prompt_context.go` | `IAgentBuildMessageContext`, `IUserWorkflowSessionContext`, `IWorkflowPromptContextManager` | 工作流上下文管理 |

#### serverIds/index.go — 服务获取

提供 `GetXxx()` 方法从 ore 容器获取服务实例。**所有模块必须通过此包获取依赖**。

```go
// 示例
func GetAgentManager() interfaces.IAgentManager {
    ctx := context.Background()
    v, _ := ore.Get[interfaces.IAgentManager](ctx)
    return v
}
```

#### 其他子目录

| 目录 | 用途 |
|------|------|
| `config/` | 配置结构体（模型信息、RAG 配置、Token 统计、工具调用配置、聊天设置、文件访问、上下文压缩策略等） |
| `messages/` | 消息类型定义（智能体、用户、工具、技能、工作流、认证、内存、页面路由等）。用户类型包含 `AgentType` 字段支持绑定智能体或智能体组 |
| `enums/` | 枚举类型（ChannelMessageType、WorkflowState 等） |
| `exceptions/` | 自定义异常 |
| `datastructs/tables/` | 数据库表结构体（Entity、User、Linq 查询构建器） |
| `databaseid/` | 数据库配置 |
| `mate/` | 知识库元数据 |
| `utils/` | 工具函数（智能体、消息、字符串、sleep） |

---

### gateway — HTTP 网关

基于 gin 框架的 HTTP/WebSocket 网关服务。

#### 核心文件

| 文件 | 用途 |
|------|------|
| `main.go` | 入口，启动流程编排 |
| `server.go` | `GatewayServer` 结构体，Gin 引擎配置、WebSocket、中间件、静态文件 |
| `inject.go` | 服务注册到 ore 容器（按依赖顺序） |
| `initializer.go` | 模块初始化（加载工具、智能体、技能、用户等） |

#### routes/ — API 路由

| 文件 | 路由前缀 | 用途 |
|------|----------|------|
| `agents.go` | `/api/agents` | 智能体 CRUD、组管理 |
| `config.go` | `/api/config` | 配置读写 |
| `knowledge.go` | `/api/knowledge` | 知识库查询 |
| `knowledges.go` | `/api/knowledges` | 知识库组管理 |
| `mcps.go` | `/api/mcps` | MCP 服务管理 |
| `messages.go` | `/api/messages` | 消息历史查询 |
| `models.go` | `/api/models` | 模型配置管理 |
| `session.go` | `/api/session` | 会话管理 |
| `skills.go` | `/api/skills` | 技能 CRUD |
| `tasks.go` | `/api/tasks` | 定时任务管理 |
| `tools.go` | `/api/tools` | 工具管理 |
| `upload.go` | `/api/upload` | 文件上传 |
| `users.go` | `/api/users` | 用户管理、登录/刷新 Token、用户智能体绑定（支持 agent/group 类型） |
| `workspace.go` | `/api/workspace` | 工作空间管理 |
| `issues.go` | `/api/issues` | 问题看板 |
| `logs.go` | `/api/logs` | 日志查询 |
| `index.go` | — | 路由注册入口、健康检查 |

#### channel/ — WebSocket 通道

`ws_channel.go` — WebSocket 消息通道实现，处理客户端实时通信。

#### middleware/ — 中间件

`auth.go` — JWT 认证中间件。

#### managers/ — 管理器

| 文件 | 用途 |
|------|------|
| `user_manager.go` | 用户管理器实现 |
| `page_router_manager.go` | 自定义页面路由管理 |

#### services/ — 业务服务

| 文件 | 用途 |
|------|------|
| `group_export.go` | 智能体组导出 |
| `group_import.go` | 智能体组导入 |
| `token_blacklist.go` | Token 黑名单管理 |

#### utils/ — 工具函数

| 文件 | 用途 |
|------|------|
| `auth.go` | JWT 工具函数 |
| `password.go` | 密码哈希和验证 |
| `archive.go` | 压缩/解压工具 |
| `file_parser.go` | 文件解析 |
| `url_fetcher.go` | URL 内容抓取 |
| `message_converter.go` | 消息格式转换 |

---

### ai — AI 模块

负责 AI 模型调用、智能体管理、技能管理和工具管理。

| 文件 | 用途 |
|------|------|
| `register.go` | 注册 IModel、IAgentManager、ISkillManager、IToolsManager |
| `model.go` | AI 模型实现（OpenAI API 兼容） |
| `agent.go` | 智能体实现 |
| `agent_manager.go` | 智能体管理器（加载、CRUD、组管理） |
| `skill.go` | 技能实现 |
| `skill_manager.go` | 技能管理器 |
| `tools_manager.go` | 工具管理器（内置工具 + MCP 工具） |
| `abort_error.go` | 流式回复中止错误 |
| `datastructs/` | AI 数据结构定义 |
| `utils/` | AI 工具函数 |

#### inner_tools/ — 内置工具库

| 文件 | 工具库 | 用途 |
|------|--------|------|
| `file_operator_library.go` | 文件操作工具 | 文件读写、目录操作 |
| `env_manager_library.go` | 环境管理工具 | 环境变量管理 |
| `cron_task_library.go` | 定时任务工具 | 定时任务 CRUD |
| `agent_skills_manager_library.go` | 技能管理工具 | 技能 CRUD |
| `static_page_manager_library.go` | 静态页面管理工具 | 页面路由管理 |
| `tool_utils.go` | — | 工具调用上下文工具 |
| `datastructs.go` | — | 工具数据结构 |

#### inner_tools/files/ — 文件操作工具

| 文件 | 用途 |
|------|------|
| `file_read.go` | 文件读取 |
| `file_write.go` | 文件写入 |
| `file_editor.go` | 文件编辑（精确替换） |
| `file_glob.go` | 文件模式匹配（Glob） |
| `file_grep.go` | 文件内容搜索（Grep） |

#### messages/openai/ — OpenAI 消息处理

`handle_message.go` — 处理 OpenAI API 响应消息。

---

### execute — 执行引擎

消息执行引擎，负责会话管理和消息处理。

| 文件 | 用途 |
|------|------|
| `register.go` | 注册 IMessageOrientedMiddleware、IMessageRunner、IMessageBusManager |
| `message_runner.go` | 消息运行器（启动/停止会话、运行消息） |
| `message_middleware.go` | 消息中间件（通道注册、事件发送） |
| `session_runtime.go` | 会话运行时（运行智能体、会话服务） |
| `issue_message_bus.go` | 问题看板消息总线 |
| `runner.go` | 消息执行核心逻辑 |
| `utils.go` | 执行工具函数 |

---

### prompt — 提示词模块

管理工作流提示词上下文。

| 文件 | 用途 |
|------|------|
| `workflow/workflow_prompt_context_manager.go` | 工作流上下文管理器（创建/保存/获取上下文） |
| `workflow/agent_build_message_context.go` | 智能体构建消息上下文（消息管理、工具调用、记忆操作） |
| `workflow/user_session_message_context.go` | 用户会话上下文 |
| `workflow/command_message_handle.go` | 命令消息处理 |
| `workflow/context_cache.go` | 上下文缓存 |
| `prompt_utils/utils.go` | 提示词工具函数 |

---

### memory — 记忆模块

智能体记忆系统，支持上下文自动压缩。

| 文件 | 用途 |
|------|------|
| `register.go` | 注册 IAgentMemorySystem |
| `memory_system.go` | 记忆系统实现 |
| `context_auto_compact.go` | 上下文自动压缩（Token 超限时自动摘要） |
| `utils/file_utils.go` | 记忆文件操作 |
| `utils/token_utils.go` | Token 计算工具 |
| `utils/vector_utils.go` | 向量相似度计算 |

---

### rag — RAG 知识检索

| 文件 | 用途 |
|------|------|
| `knowledge_manager.go` | 知识库管理器实现（查询、组管理） |

---

### embed — 文本嵌入

| 文件 | 用途 |
|------|------|
| `register.go` | 注册 ITextEmbedding |
| `text_embedding.go` | 文本嵌入实现 |
| `chunk_splice.go` | 文本分块处理 |
| `python/` | Python 嵌入服务（sentence-transformers） |

---

### mcps — MCP 工具协议

Model Context Protocol 客户端，支持多种传输方式。

| 文件 | 用途 |
|------|------|
| `mcp_manager.go` | MCP 管理器 |
| `clients/factory.go` | 客户端工厂（根据传输类型创建客户端） |
| `clients/base_client.go` | 基础客户端 |
| `clients/stdio_client.go` | STDIO 传输客户端 |
| `clients/http_client.go` | HTTP 传输客户端 |
| `clients/sse_client.go` | SSE 传输客户端 |
| `clients/websocket_client.go` | WebSocket 传输客户端 |
| `clients/streamable_http_client.go` | Streamable HTTP 传输客户端 |
| `clients/sdk_client.go` | SDK 客户端 |
| `clients/types.go` | 类型定义 |

**支持的传输类型**: STDIO、HTTP、SSE、WebSocket、Streamable HTTP

---

### tasks — 定时任务

| 文件 | 用途 |
|------|------|
| `register.go` | 注册 ITaskManager |
| `cron_task_manager.go` | 定时任务管理器（创建/删除/执行任务） |

---

### env — 环境管理

| 文件 | 用途 |
|------|------|
| `register.go` | 注册 IProcessEnvManager |
| `env_manager.go` | 环境管理器实现 |
| `env_process.go` | 环境进程管理 |
| `sysprocattr_unix.go` | Unix 系统进程属性 |
| `sysprocattr_windows.go` | Windows 系统进程属性 |

---

### logger — 日志模块

| 文件 | 用途 |
|------|------|
| `register.go` | 注册 ILogger |
| `logger_impl.go` | 日志实现（支持回调、日志级别） |

---

### impls — 接口实现

| 文件 | 用途 |
|------|------|
| `register.go` | 注册 IPowerClawConfig |
| `power_claw_config.go` | 配置实现（加载/保存配置、模型管理） |

---

### jsonrpc_transport — JSON-RPC 传输层

| 文件 | 用途 |
|------|------|
| `transport.go` | 传输层基础定义 |
| `websocket_transport.go` | WebSocket 传输实现 |
| `handler.go` | JSON-RPC 请求处理器 |
| `rpc.go` | RPC 方法注册 |
| `transport_middleware.go` | 传输中间件 |
| `utils.go` | 工具函数 |

---

### node-manager — Node.js 进程管理

| 文件 | 用途 |
|------|------|
| `node_manager.go` | Node.js 进程管理器 |
| `types.go` | 类型定义 |

---

### python-manager — Python 进程管理

| 文件 | 用途 |
|------|------|
| `python_manager.go` | Python 进程管理器 |
| `uv_manager.go` | uv 包管理器集成 |
| `types.go` | 类型定义 |

---

## 核心工作流

### 消息处理流程

```
用户消息 → WebSocket 通道 (IMessageChannel)
  → 消息中间件 (IMessageOrientedMiddleware)
  → 消息运行器 (IMessageRunner)
  → 会话运行时 (ISessionRuntime)
  → 智能体构建上下文 (IAgentBuildMessageContext)
  → AI 模型调用 (IModel.Chat)
  → 工具调用 (IToolsManager.ExecuteTool)
  → 流式响应 → WebSocket 通道 → 前端
```

### 会话管理

- **会话来源**: Web、Desktop、Tasks、MessageBoard
- **消息运行类型**: 智能体/组运行、问题看板消息、用户回答
- **会话状态**: WorkflowState 枚举管理
- **上下文压缩**: Token 超限时自动摘要压缩

### 工具系统

- **内置工具**: 文件操作（read/write/grep/glob/editor）、环境管理、定时任务、技能管理、静态页面管理
- **MCP 工具**: 通过 MCP 协议接入外部工具（支持 STDIO/HTTP/SSE/WebSocket/Streamable HTTP）
- **工具库类型**: System（系统内置）、Mcp（MCP 协议）

### 知识库 (RAG)

- 知识库组管理（创建、查询、删除）
- 文档向量化存储
- 语义检索（文本嵌入 + 向量相似度）

---

## 依赖注入模式

### 注册服务

```go
// 在模块的 Register() 函数中注册
func Register() {
    ore.RegisterFunc[interfaces.IKnowledgeManager](
        ore.Singleton,
        func(ctx context.Context) (interfaces.IKnowledgeManager, context.Context) {
            return NewKnowledgeManager(), ctx
        },
    )
}
```

### 获取服务

```go
// 通过 serverIds 包获取
func getAgentManager() interfaces.IAgentManager {
    return serverids.GetAgentManager()
}
```

---

## WebSocket API

连接地址: `ws://host:port/ws?token=xxx&sessionId=xxx`

协议: JSON-RPC 2.0

### 请求方法（前端→后端）

| 方法 | 用途 |
|------|------|
| `messageChannel/handleAuth` | 认证 |
| `messageChannel/fromWebUserMessage` | 发送用户消息 |
| `messageChannel/startNewSession` | 开始新会话 |
| `messageChannel/switchToHistory` | 切换到历史会话 |
| `onWeb/terminateSession` | 终止会话 |

### 通知方法（后端→前端）

| 方法 | 用途 |
|------|------|
| `onWeb/assistantMessage` | 流式助手消息 |
| `onWeb/done` | 消息处理完成 |
| `onWeb/error` | 错误通知 |
| `onWeb/toolCallBefore` | 工具调用开始 |
| `onWeb/toolCallSuccess` | 工具调用成功 |
| `onWeb/toolCallFailed` | 工具调用失败 |
| `onWeb/agentDone` | 智能体处理完成 |
| `onWeb/askAgentMessage` | 智能体提问 |
| `onWeb/askUserMessage` | 向用户提问 |
| `onWeb/updateAgentTokens` | 更新 Token 统计 |

---

## 技术栈

| 组件 | 技术 |
|------|------|
| HTTP 框架 | gin |
| 依赖注入 | ore (`github.com/firasdarwish/ore`) |
| WebSocket | gorilla/websocket |
| 数据库 | MongoDB |
| AI 模型 | OpenAI API 兼容 (`sashabaranov/go-openai`) |
| MCP | Model Context Protocol (`modelcontextprotocol/go-sdk`) |
| Go 版本 | 1.25.0 |
