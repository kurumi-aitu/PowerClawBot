# MCP 客户端删除 headers 字段设计文档

**日期**: 2026-06-16  
**状态**: 已确认

## 背景

MCP 客户端配置中存在 `headers` 和 `env` 两个字段，本质都是键值对 JSON。
目标是统一为 `env` 一个字段，`env` 的键值对同时作为 HTTP 请求头注入（HTTP/SSE/WebSocket/StreamableHTTP 客户端）和进程环境变量（Stdio 客户端）。

## 设计决策

**方案 C**：完全合并不加前缀——`env` 中所有键值对对 HTTP/SSE/WebSocket/StreamableHTTP 客户端同时作为 HTTP 请求头注入。

## 第一节：数据模型变更

### Go 后端 `MCPClientConfig`（`background/common/messages/tools.go`）
- 删除 `Headers map[string]string` 字段

### 数据库 `mcp_services` 表
- 建表语句删除 `headers TEXT` 列
- 尾部追加迁移语句：`ALTER TABLE mcp_services DROP COLUMN IF EXISTS headers`

### `MCPServiceRow`（`repositories/tables.go`）/ `mcpServiceRow`（`mcps/mcp_manager.go`）
- 删除 `Headers *string` 字段

### 前端 `MCPClientConfig`（`api-gateway/src/types/common-interfaces.ts`）
- 删除 `headers?: Record<string, string>` 字段

### 前端简化配置解析（`AddMCPDialog.vue` 的 `fillFormFromRawConfig`）
- 解析 JSON 时，若存在 `headers` 字段，将其键值对合并到 `env` 中
- 合并规则：`env = { ...parsedEnv, ...parsedHeaders }`，headers 同名 key 覆盖 env

## 第二节：客户端行为变更

### `IToolsLibrary` 接口（`common/interfaces/tools.go`）
- `Fork` 签名：`Fork(envs map[string]string) IToolsLibrary` → `Fork(envs map[string]string) (IToolsLibrary, error)`

### 所有客户端 Fork 方法
- 创建新实例后调用 `Connect()`
- 成功返回 `(newClient, nil)`，失败返回 `(nil, err)`

### `BaseMCPClient.Fork`（基类默认实现）
- 返回 `(c, nil)`

### HTTP / SSE / StreamableHTTP 客户端
- `buildHTTPClient` 参数由 `headers map[string]string` 改为 `env map[string]string`
- 三个客户端创建时传入 `config.Env` 而非 `config.Headers`

### WebSocket 客户端
- 删除结构体 `headers map[string]string` 字段
- 使用 `config.Env` 注入 `wsConfig.Header`

### `UserToolsLibraryManager`（`agents/user_tools_library_manager.go`）
- 两处 Fork 调用检查 error，失败时向上返回错误，不加入用户池

## 第三节：数据库与仓储层变更

### `repositories/migrate.go`
- 建表语句删除 `headers TEXT`
- 尾部追加 `ALTER TABLE mcp_services DROP COLUMN IF EXISTS headers`

### `repositories/tables.go`
- `MCPServiceRow` 删除 `Headers *string`

### `repositories/mcp_repository.go`
- `Create` Columns/Values 删除 `headers`
- `Update` 删除 `Set("headers", service.Headers)`

### `mcps/mcp_manager.go`
- `mcpServiceRow` 删除 `Headers *string`
- `rowToMCPClientConfig` 删除 headers 解析
- `mcpClientConfigToRow` 删除 headers 序列化
- `dbCreate` / `dbUpdate` 删除 `headers` 列操作

## 第四节：前端对话框变更

### `AddMCPDialog.vue`
- 删除 `headersInput` ref 及相关 watch、重置逻辑
- 删除详细配置"请求头" `JsonEditor` 表单项
- `handleSubmit` 删除 headers 解析和赋值
- `fillFormFromRawConfig` 将 `config.headers` 合并进 `envInput`（headers 同名 key 覆盖 env）

### `api-gateway/src/types/common-interfaces.ts`
- 删除 `headers?: Record<string, string>`
