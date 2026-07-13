# MCP 删除 headers 字段实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 删除 MCP 客户端配置中的 `headers` 字段，统一使用 `env` 字段，`env` 键值对同时作为 HTTP 请求头（HTTP/SSE/WS/StreamableHTTP）和进程环境变量（Stdio）注入；Fork 后自动连接并获取工具列表，连接失败返回错误。

**Architecture:** 修改分四层：①Go 数据模型删除 Headers 字段；②各 MCP 客户端用 Env 替代 Headers，并修复 Fork 签名（返回 error）；③数据库/仓储层删除 headers 列；④前端类型和对话框同步更新。

**Tech Stack:** Go 1.25、gin、sqlx/squirrel（SQLite + PostgreSQL）、Vue 3 + TypeScript + Element Plus

---

## 文件变更清单

| 文件 | 操作 |
|------|------|
| `background/common/messages/tools.go` | 修改：删除 `Headers` 字段 |
| `background/common/interfaces/tools.go` | 修改：`Fork` 签名返回 `(IToolsLibrary, error)` |
| `background/mcps/clients/base_client.go` | 修改：`Fork` 基类签名，删除 `mergeEnvs` 中无关逻辑（保持不变） |
| `background/mcps/clients/sse_client.go` | 修改：`buildHTTPClient` 参数改为 `env`，`Fork` 返回 error |
| `background/mcps/clients/http_client.go` | 修改：使用 `config.Env`，`Fork` 返回 error |
| `background/mcps/clients/streamable_http_client.go` | 修改：使用 `config.Env`，`Fork` 返回 error |
| `background/mcps/clients/websocket_client.go` | 修改：删除 `headers` 字段，改用 `config.Env`，`Fork` 返回 error |
| `background/mcps/clients/stdio_client.go` | 修改：`Fork` 返回 error |
| `background/agents/user_tools_library_manager.go` | 修改：Fork 调用处理 error |
| `background/repositories/tables.go` | 修改：`MCPServiceRow` 删除 `Headers` |
| `background/repositories/mcp_repository.go` | 修改：删除所有 `headers` 列操作 |
| `background/repositories/migrate.go` | 修改：建表删除 `headers`，追加 DROP COLUMN 迁移 |
| `background/mcps/mcp_manager.go` | 修改：`mcpServiceRow` 删除 `Headers`，转换函数删除 headers |
| `front/packages/api-gateway/src/types/common-interfaces.ts` | 修改：删除 `headers` 字段 |
| `front/packages/web-ui/src/views/Tools/components/AddMCPDialog.vue` | 修改：删除 headers UI，简化配置解析合并到 env |

---

## Task 1：修改 Go 数据模型 — 删除 Headers 字段

**Files:**
- Modify: `background/common/messages/tools.go`
- Modify: `background/common/interfaces/tools.go`

- [ ] **Step 1: 删除 `MCPClientConfig.Headers` 字段**

编辑 `background/common/messages/tools.go`，将：

```go
// MCPClientConfig MCP 客户端配置
type MCPClientConfig struct {
	// 唯一标识（必填，用于标识 MCP 服务实例）
	ID string `json:"id"`
	// 依赖的python 或者 node 的版本
	Version string `json:"version,omitempty"`
	// 依赖项 是否依赖 python 或 node
	Dependency string `json:"dependency,omitempty"` // 'python' | 'node'
	// 传输类型
	TransportType MCPTransportType `json:"transportType"`
	// 命令
	Command string `json:"command,omitempty"`
	// 命令参数
	Args []string `json:"args,omitempty"`
	// URL
	Url string `json:"url,omitempty"`
	// 请求头
	Headers map[string]string `json:"headers,omitempty"`
	// 超时时间
	Timeout int `json:"timeout,omitempty"`
	// 是否使用 shell
	Shell bool `json:"shell"`
	// 客户端名称
	Name string `json:"name"`
	// 客户端描述
	Describe string `json:"describe"`
	// 环境变量
	Env map[string]string `json:"env,omitempty"`
}
```

改为：

```go
// MCPClientConfig MCP 客户端配置
type MCPClientConfig struct {
	// 唯一标识（必填，用于标识 MCP 服务实例）
	ID string `json:"id"`
	// 依赖的python 或者 node 的版本
	Version string `json:"version,omitempty"`
	// 依赖项 是否依赖 python 或 node
	Dependency string `json:"dependency,omitempty"` // 'python' | 'node'
	// 传输类型
	TransportType MCPTransportType `json:"transportType"`
	// 命令
	Command string `json:"command,omitempty"`
	// 命令参数
	Args []string `json:"args,omitempty"`
	// URL
	Url string `json:"url,omitempty"`
	// 超时时间
	Timeout int `json:"timeout,omitempty"`
	// 是否使用 shell
	Shell bool `json:"shell"`
	// 客户端名称
	Name string `json:"name"`
	// 客户端描述
	Describe string `json:"describe"`
	// 环境变量（对 HTTP/SSE/WS/StreamableHTTP 同时作为请求头注入）
	Env map[string]string `json:"env,omitempty"`
}
```

- [ ] **Step 2: 修改 `Fork` 接口签名**

编辑 `background/common/interfaces/tools.go`，将：

```go
// Fork 分叉工具库
Fork(envs map[string]string) IToolsLibrary
```

改为：

```go
// Fork 分叉工具库，失败时返回 error
Fork(envs map[string]string) (IToolsLibrary, error)
```

- [ ] **Step 3: 编译检查**

```bash
cd background && go build ./...
```

预期：编译失败，报告所有 `Fork` 方法签名不匹配（正常，后续任务修复）

- [ ] **Step 4: Commit**

```bash
git add background/common/messages/tools.go background/common/interfaces/tools.go
git commit -m "refactor(mcp): 删除 MCPClientConfig.Headers 字段，Fork 接口返回 error"
```

---

## Task 2：修改客户端 — sse_client.go（含 buildHTTPClient）

**Files:**
- Modify: `background/mcps/clients/sse_client.go`

- [ ] **Step 1: 修改 `buildHTTPClient` 参数并更新 SSE 客户端**

将整个 `background/mcps/clients/sse_client.go` 替换为：

```go
package clients

import (
	"fmt"
	"net/http"
	"power-claw-bot/common/interfaces"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// SSEMCPClient SSE（Server-Sent Events）MCP 客户端
type SSEMCPClient struct {
	*sdkMCPClient
}

// NewSSEMCPClient 创建 SSE MCP 客户端
func NewSSEMCPClient(config interfaces.MCPClientConfig) (*SSEMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for SSE transport")
	}

	httpClient := buildHTTPClient(config.Env)
	transport := &mcp.SSEClientTransport{
		Endpoint:   config.Url,
		HTTPClient: httpClient,
	}

	return &SSEMCPClient{
		sdkMCPClient: newSDKMCPClient(config, transport),
	}, nil
}

// Fork 用叠加后的环境变量创建新的 SSE 客户端实例并连接
func (c *SSEMCPClient) Fork(envs map[string]string) (interfaces.IToolsLibrary, error) {
	newClient, err := NewSSEMCPClient(mergeEnvs(c.config, envs))
	if err != nil {
		return nil, err
	}
	if err := newClient.Connect(); err != nil {
		return nil, err
	}
	return newClient, nil
}

// Connect 连接
func (c *SSEMCPClient) Connect() error {
	return c.sdkMCPClient.Connect()
}

// Disconnect 断开连接
func (c *SSEMCPClient) Disconnect() {
	c.sdkMCPClient.Disconnect()
}

// buildHTTPClient 创建带自定义请求头的 HTTP 客户端
// env 中所有键值对同时作为 HTTP 请求头注入
func buildHTTPClient(env map[string]string) *http.Client {
	if len(env) == 0 {
		return &http.Client{}
	}

	return &http.Client{
		Transport: &headerTransport{
			base:    http.DefaultTransport,
			headers: env,
		},
	}
}

// headerTransport 在每次 HTTP 请求中自动添加固定请求头
type headerTransport struct {
	base    http.RoundTripper
	headers map[string]string
}

func (t *headerTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	// 克隆请求避免修改原始请求
	clone := req.Clone(req.Context())
	for k, v := range t.headers {
		clone.Header.Set(k, v)
	}
	return t.base.RoundTrip(clone)
}
```

- [ ] **Step 2: Commit**

```bash
git add background/mcps/clients/sse_client.go
git commit -m "refactor(mcp): SSE 客户端用 env 替代 headers，Fork 返回 error 并自动连接"
```

---

## Task 3：修改客户端 — http_client.go

**Files:**
- Modify: `background/mcps/clients/http_client.go`

- [ ] **Step 1: 更新 HTTP 客户端**

将整个 `background/mcps/clients/http_client.go` 替换为：

```go
package clients

import (
	"fmt"
	"power-claw-bot/common/interfaces"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// HTTPMCPClient HTTP MCP 客户端
type HTTPMCPClient struct {
	*sdkMCPClient
}

// NewHTTPMCPClient 创建 HTTP MCP 客户端
func NewHTTPMCPClient(config interfaces.MCPClientConfig) (*HTTPMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for HTTP transport")
	}

	httpClient := buildHTTPClient(config.Env)
	transport := &mcp.StreamableClientTransport{
		Endpoint:   config.Url,
		HTTPClient: httpClient,
	}

	return &HTTPMCPClient{
		sdkMCPClient: newSDKMCPClient(config, transport),
	}, nil
}

// Fork 用叠加后的环境变量创建新的 HTTP 客户端实例并连接
func (c *HTTPMCPClient) Fork(envs map[string]string) (interfaces.IToolsLibrary, error) {
	newClient, err := NewHTTPMCPClient(mergeEnvs(c.config, envs))
	if err != nil {
		return nil, err
	}
	if err := newClient.Connect(); err != nil {
		return nil, err
	}
	return newClient, nil
}

// Connect 连接
func (c *HTTPMCPClient) Connect() error {
	return c.sdkMCPClient.Connect()
}

// Disconnect 断开连接
func (c *HTTPMCPClient) Disconnect() {
	c.sdkMCPClient.Disconnect()
}
```

- [ ] **Step 2: Commit**

```bash
git add background/mcps/clients/http_client.go
git commit -m "refactor(mcp): HTTP 客户端用 env 替代 headers，Fork 返回 error 并自动连接"
```

---

## Task 4：修改客户端 — streamable_http_client.go

**Files:**
- Modify: `background/mcps/clients/streamable_http_client.go`

- [ ] **Step 1: 更新 StreamableHTTP 客户端**

将整个 `background/mcps/clients/streamable_http_client.go` 替换为：

```go
package clients

import (
	"fmt"
	"power-claw-bot/common/interfaces"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// StreamableHTTPMCPClient Streamable HTTP MCP 客户端
type StreamableHTTPMCPClient struct {
	*sdkMCPClient
}

// NewStreamableHTTPMCPClient 创建 Streamable HTTP MCP 客户端
func NewStreamableHTTPMCPClient(config interfaces.MCPClientConfig) (*StreamableHTTPMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for streamable HTTP transport")
	}

	httpClient := buildHTTPClient(config.Env)
	transport := &mcp.StreamableClientTransport{
		Endpoint:   config.Url,
		HTTPClient: httpClient,
	}

	return &StreamableHTTPMCPClient{
		sdkMCPClient: newSDKMCPClient(config, transport),
	}, nil
}

// Fork 用叠加后的环境变量创建新的 StreamableHTTP 客户端实例并连接
func (c *StreamableHTTPMCPClient) Fork(envs map[string]string) (interfaces.IToolsLibrary, error) {
	newClient, err := NewStreamableHTTPMCPClient(mergeEnvs(c.config, envs))
	if err != nil {
		return nil, err
	}
	if err := newClient.Connect(); err != nil {
		return nil, err
	}
	return newClient, nil
}

// Connect 连接
func (c *StreamableHTTPMCPClient) Connect() error {
	return c.sdkMCPClient.Connect()
}

// Disconnect 断开连接
func (c *StreamableHTTPMCPClient) Disconnect() {
	c.sdkMCPClient.Disconnect()
}
```

- [ ] **Step 2: Commit**

```bash
git add background/mcps/clients/streamable_http_client.go
git commit -m "refactor(mcp): StreamableHTTP 客户端用 env 替代 headers，Fork 返回 error 并自动连接"
```

---

## Task 5：修改客户端 — websocket_client.go

**Files:**
- Modify: `background/mcps/clients/websocket_client.go`

- [ ] **Step 1: 更新 WebSocket 客户端**

在 `background/mcps/clients/websocket_client.go` 中：

1. 删除结构体 `headers map[string]string` 字段：

```go
// WebSocketMCPClient WebSocket MCP 客户端
type WebSocketMCPClient struct {
	*BaseMCPClient
	wsURL  string
	conn   *websocket.Conn
	nextID atomic.Int64
	mu     sync.Mutex
	pending map[int64]chan MCPMessage
}
```

2. 在 `NewWebSocketMCPClient` 中删除 `headers: config.Headers` 赋值：

```go
return &WebSocketMCPClient{
	BaseMCPClient: NewBaseMCPClient(config),
	wsURL:         u.String(),
	pending:       make(map[int64]chan MCPMessage),
}, nil
```

3. 在 `Connect` 方法中将 `c.headers` 改为 `c.config.Env`：

```go
for k, v := range c.config.Env {
	wsConfig.Header.Set(k, v)
}
```

4. 修改 `Fork` 方法签名和实现：

```go
// Fork 用叠加后的环境变量创建新的 WebSocket 客户端实例并连接
func (c *WebSocketMCPClient) Fork(envs map[string]string) (interfaces.IToolsLibrary, error) {
	newClient, err := NewWebSocketMCPClient(mergeEnvs(c.config, envs))
	if err != nil {
		return nil, err
	}
	if err := newClient.Connect(); err != nil {
		return nil, err
	}
	return newClient, nil
}
```

- [ ] **Step 2: Commit**

```bash
git add background/mcps/clients/websocket_client.go
git commit -m "refactor(mcp): WebSocket 客户端用 env 替代 headers，Fork 返回 error 并自动连接"
```

---

## Task 6：修改客户端 — stdio_client.go 和 base_client.go

**Files:**
- Modify: `background/mcps/clients/stdio_client.go`
- Modify: `background/mcps/clients/base_client.go`

- [ ] **Step 1: 修改 Stdio Fork 方法签名**

编辑 `background/mcps/clients/stdio_client.go`，将：

```go
// Fork 用叠加后的环境变量创建新的 Stdio 客户端实例
func (c *StdioMCPClient) Fork(envs map[string]string) interfaces.IToolsLibrary {
	newClient, err := NewStdioMCPClient(mergeEnvs(c.config, envs), c.envManager)
	if err != nil {
		return c
	}
	return newClient
}
```

改为：

```go
// Fork 用叠加后的环境变量创建新的 Stdio 客户端实例并连接
func (c *StdioMCPClient) Fork(envs map[string]string) (interfaces.IToolsLibrary, error) {
	newClient, err := NewStdioMCPClient(mergeEnvs(c.config, envs), c.envManager)
	if err != nil {
		return nil, err
	}
	if err := newClient.Connect(); err != nil {
		return nil, err
	}
	return newClient, nil
}
```

- [ ] **Step 2: 修改 BaseMCPClient Fork 方法签名**

编辑 `background/mcps/clients/base_client.go`，将：

```go
// Fork 基类默认实现：返回自身（各子类应覆盖此方法）
func (c *BaseMCPClient) Fork(_ map[string]string) interfaces.IToolsLibrary {
	return c
}
```

改为：

```go
// Fork 基类默认实现：返回自身（各子类应覆盖此方法）
func (c *BaseMCPClient) Fork(_ map[string]string) (interfaces.IToolsLibrary, error) {
	return c, nil
}
```

- [ ] **Step 3: 编译检查（此时所有客户端 Fork 已修复，剩余调用方）**

```bash
cd background && go build ./...
```

预期：编译失败，报告 `user_tools_library_manager.go` 中 Fork 调用不匹配（正常，下一任务修复）

- [ ] **Step 4: Commit**

```bash
git add background/mcps/clients/stdio_client.go background/mcps/clients/base_client.go
git commit -m "refactor(mcp): Stdio/Base 客户端 Fork 返回 error 并自动连接"
```

---

## Task 7：修改 Fork 调用方 — UserToolsLibraryManager

**Files:**
- Modify: `background/agents/user_tools_library_manager.go`

- [ ] **Step 1: 修改 `GetToolsForUserByAgent` 中的 Fork 调用**

编辑 `background/agents/user_tools_library_manager.go`，找到：

```go
if found == nil {
    forked := originalLib.Fork(m.buildForkEnvs(userId))

    m.mu.Lock()
    // 双重检查，防止并发重复 fork
    if m.findInPool(userId, libId) == nil {
        m.userPools[userId] = append(m.userPools[userId], forked)
    }
    m.mu.Unlock()
}
```

改为：

```go
if found == nil {
    forked, err := originalLib.Fork(m.buildForkEnvs(userId))
    if err != nil {
        return nil, fmt.Errorf("fork 工具库失败 [%s]: %w", libId, err)
    }

    m.mu.Lock()
    // 双重检查，防止并发重复 fork
    if m.findInPool(userId, libId) == nil {
        m.userPools[userId] = append(m.userPools[userId], forked)
    }
    m.mu.Unlock()
}
```

- [ ] **Step 2: 修改 `GetToolForUserByToolName` 中的 Fork 调用**

找到：

```go
// fork 并写入用户池（双重检查）
forked := originalLib.Fork(m.buildForkEnvs(userId))

m.mu.Lock()
if m.findInPool(userId, libId) == nil {
    m.userPools[userId] = append(m.userPools[userId], forked)
}
forkedLib := m.findInPool(userId, libId)
m.mu.Unlock()
```

改为：

```go
// fork 并写入用户池（双重检查）
forked, err := originalLib.Fork(m.buildForkEnvs(userId))
if err != nil {
    return interfaces.ITools{}, fmt.Errorf("fork 工具库失败 [%s]: %w", libId, err)
}

m.mu.Lock()
if m.findInPool(userId, libId) == nil {
    m.userPools[userId] = append(m.userPools[userId], forked)
}
forkedLib := m.findInPool(userId, libId)
m.mu.Unlock()
```

- [ ] **Step 3: 编译检查（此时 Go 后端应全部通过）**

```bash
cd background && go build ./...
```

预期：编译成功，无错误

- [ ] **Step 4: Commit**

```bash
git add background/agents/user_tools_library_manager.go
git commit -m "refactor(mcp): UserToolsLibraryManager Fork 调用处理 error"
```

---

## Task 8：修改数据库与仓储层

**Files:**
- Modify: `background/repositories/tables.go`
- Modify: `background/repositories/mcp_repository.go`
- Modify: `background/repositories/migrate.go`
- Modify: `background/mcps/mcp_manager.go`

- [ ] **Step 1: 修改 `MCPServiceRow` 删除 Headers 字段**

编辑 `background/repositories/tables.go`，将：

```go
// MCPServiceRow MCP 服务表行（对应 mcp_services 表）
type MCPServiceRow struct {
	ID            string  `db:"id"`
	Name          string  `db:"name"`
	Description   *string `db:"description"`
	TransportType string  `db:"transport_type"`
	Command       *string `db:"command"`
	Args          *string `db:"args"` // JSON
	URL           *string `db:"url"`
	Headers       *string `db:"headers"` // JSON
	Env           *string `db:"env"`     // JSON
	Timeout       int     `db:"timeout"`
	Shell         bool    `db:"shell"`
	Dependency    *string `db:"dependency"`
	Version       *string `db:"version"`
	IsEnabled     bool    `db:"is_enabled"`
	CreatedAt     int64   `db:"created_at"`
	UpdatedAt     int64   `db:"updated_at"`
}
```

改为：

```go
// MCPServiceRow MCP 服务表行（对应 mcp_services 表）
type MCPServiceRow struct {
	ID            string  `db:"id"`
	Name          string  `db:"name"`
	Description   *string `db:"description"`
	TransportType string  `db:"transport_type"`
	Command       *string `db:"command"`
	Args          *string `db:"args"` // JSON
	URL           *string `db:"url"`
	Env           *string `db:"env"` // JSON
	Timeout       int     `db:"timeout"`
	Shell         bool    `db:"shell"`
	Dependency    *string `db:"dependency"`
	Version       *string `db:"version"`
	IsEnabled     bool    `db:"is_enabled"`
	CreatedAt     int64   `db:"created_at"`
	UpdatedAt     int64   `db:"updated_at"`
}
```

- [ ] **Step 2: 修改 `mcp_repository.go` 删除 headers 列操作**

编辑 `background/repositories/mcp_repository.go`：

`Create` 方法中将：

```go
query, args, err := b.Insert("mcp_services").
    Columns("id", "name", "description", "transport_type", "command", "args", "url",
        "headers", "env", "timeout", "shell", "dependency", "version", "is_enabled", "created_at", "updated_at").
    Values(service.ID, service.Name, service.Description, service.TransportType, service.Command, service.Args, service.URL,
        service.Headers, service.Env, service.Timeout, service.Shell, service.Dependency, service.Version,
        service.IsEnabled, service.CreatedAt, service.UpdatedAt).
    ToSql()
```

改为：

```go
query, args, err := b.Insert("mcp_services").
    Columns("id", "name", "description", "transport_type", "command", "args", "url",
        "env", "timeout", "shell", "dependency", "version", "is_enabled", "created_at", "updated_at").
    Values(service.ID, service.Name, service.Description, service.TransportType, service.Command, service.Args, service.URL,
        service.Env, service.Timeout, service.Shell, service.Dependency, service.Version,
        service.IsEnabled, service.CreatedAt, service.UpdatedAt).
    ToSql()
```

`Update` 方法中删除：

```go
Set("headers", service.Headers).
```

- [ ] **Step 3: 修改 `migrate.go` — 建表删除 headers 列，追加 DROP COLUMN 迁移**

编辑 `background/repositories/migrate.go`：

将 `mcp_services` 建表语句中的 `headers TEXT,` 行删除：

```go
// MCP 服务表
`CREATE TABLE IF NOT EXISTS mcp_services (
    id VARCHAR(128) PRIMARY KEY,
    name VARCHAR(128) UNIQUE NOT NULL,
    description TEXT,
    transport_type VARCHAR(32) NOT NULL,
    command VARCHAR(256),
    args TEXT,
    url VARCHAR(512),
    env TEXT,
    timeout INTEGER DEFAULT 30,
    shell BOOLEAN DEFAULT FALSE,
    dependency VARCHAR(16),
    version VARCHAR(32),
    is_enabled BOOLEAN DEFAULT TRUE,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL
)`,
```

在 `sqls` 切片末尾（`envs` 索引之后）追加迁移语句：

```go
// 迁移：删除 mcp_services 旧的 headers 列（SQLite 3.35+ / PostgreSQL 均支持）
`ALTER TABLE mcp_services DROP COLUMN IF EXISTS headers`,
```

- [ ] **Step 4: 修改 `mcp_manager.go` — mcpServiceRow 删除 Headers，转换函数同步**

编辑 `background/mcps/mcp_manager.go`：

将 `mcpServiceRow` 结构体中的 `Headers *string \`db:"headers"\` // JSON` 行删除：

```go
type mcpServiceRow struct {
	ID            string  `db:"id"`
	Name          string  `db:"name"`
	Description   *string `db:"description"`
	TransportType string  `db:"transport_type"`
	Command       *string `db:"command"`
	Args          *string `db:"args"` // JSON
	URL           *string `db:"url"`
	Env           *string `db:"env"` // JSON
	Timeout       int     `db:"timeout"`
	Shell         bool    `db:"shell"`
	Dependency    *string `db:"dependency"`
	Version       *string `db:"version"`
	IsEnabled     bool    `db:"is_enabled"`
	CreatedAt     int64   `db:"created_at"`
	UpdatedAt     int64   `db:"updated_at"`
}
```

`rowToMCPClientConfig` 函数中删除：

```go
if row.Headers != nil {
    json.Unmarshal([]byte(*row.Headers), &cfg.Headers)
}
```

`mcpClientConfigToRow` 函数中删除：

```go
if len(config.Headers) > 0 {
    data, _ := json.Marshal(config.Headers)
    s := string(data)
    row.Headers = &s
}
```

`dbCreate` 方法中将：

```go
query, args, err := b.Insert("mcp_services").
    Columns("name", "description", "transport_type", "command", "args", "url",
        "headers", "env", "timeout", "shell", "dependency", "version", "is_enabled", "created_at", "updated_at").
    Values(row.Name, row.Description, row.TransportType, row.Command, row.Args, row.URL,
        row.Headers, row.Env, row.Timeout, row.Shell, row.Dependency, row.Version,
        row.IsEnabled, row.CreatedAt, row.UpdatedAt).
    ToSql()
```

改为：

```go
query, args, err := b.Insert("mcp_services").
    Columns("name", "description", "transport_type", "command", "args", "url",
        "env", "timeout", "shell", "dependency", "version", "is_enabled", "created_at", "updated_at").
    Values(row.Name, row.Description, row.TransportType, row.Command, row.Args, row.URL,
        row.Env, row.Timeout, row.Shell, row.Dependency, row.Version,
        row.IsEnabled, row.CreatedAt, row.UpdatedAt).
    ToSql()
```

`dbUpdate` 方法中删除：

```go
Set("headers", row.Headers).
```

- [ ] **Step 5: 编译检查**

```bash
cd background && go build ./...
```

预期：编译成功，无错误

- [ ] **Step 6: Commit**

```bash
git add background/repositories/tables.go background/repositories/mcp_repository.go background/repositories/migrate.go background/mcps/mcp_manager.go
git commit -m "refactor(mcp): 数据库/仓储层删除 headers 列"
```

---

## Task 9：修改前端类型定义

**Files:**
- Modify: `front/packages/api-gateway/src/types/common-interfaces.ts`

- [ ] **Step 1: 删除 `MCPClientConfig.headers` 字段**

编辑 `front/packages/api-gateway/src/types/common-interfaces.ts`，将：

```typescript
export interface MCPClientConfig {
    /** 唯一标识（必填） */
    id: string;
    version?: string;
    dependency?: 'python' | 'node';
    transportType: MCPTransportType;
    command?: string;
    args?: string[];
    url?: string;
    headers?: Record<string, string>;
    timeout?: number;
    shell?: boolean;
    name: string;
    describe: string;
    env?: Record<string, string>;
}
```

改为：

```typescript
export interface MCPClientConfig {
    /** 唯一标识（必填） */
    id: string;
    version?: string;
    dependency?: 'python' | 'node';
    transportType: MCPTransportType;
    command?: string;
    args?: string[];
    url?: string;
    timeout?: number;
    shell?: boolean;
    name: string;
    describe: string;
    /** 环境变量（对 HTTP/SSE/WS/StreamableHTTP 同时作为 HTTP 请求头注入） */
    env?: Record<string, string>;
}
```

- [ ] **Step 2: 重新构建 api-gateway 包**

```bash
cd front/packages/api-gateway && pnpm build
```

预期：构建成功

- [ ] **Step 3: Commit**

```bash
git add front/packages/api-gateway/src/types/common-interfaces.ts
git commit -m "refactor(mcp): 前端 MCPClientConfig 删除 headers 字段"
```

---

## Task 10：修改前端对话框 AddMCPDialog.vue

**Files:**
- Modify: `front/packages/web-ui/src/views/Tools/components/AddMCPDialog.vue`

- [ ] **Step 1: 删除 headersInput ref 及相关逻辑**

编辑 `AddMCPDialog.vue`，在 `<script setup>` 中：

删除：

```typescript
const headersInput = ref('');
```

- [ ] **Step 2: 删除 watch 中 headersInput 赋值**

在 `watch(() => props.editService, ...)` 中删除：

```typescript
if (service.config.headers) {
  headersInput.value = JSON.stringify(service.config.headers, null, 2);
}
```

- [ ] **Step 3: 修改 fillFormFromRawConfig — 将 headers 合并到 env**

将：

```typescript
if (config.headers) headersInput.value = JSON.stringify(config.headers, null, 2);
if (config.env) envInput.value = JSON.stringify(config.env, null, 2);
```

改为：

```typescript
// 将 headers 合并到 env（headers 同名 key 覆盖 env）
const parsedEnv: Record<string, string> = config.env || {};
const parsedHeaders: Record<string, string> = config.headers || {};
const mergedEnv = { ...parsedEnv, ...parsedHeaders };
if (Object.keys(mergedEnv).length > 0) {
  envInput.value = JSON.stringify(mergedEnv, null, 2);
}
```

- [ ] **Step 4: 修改 handleSubmit — 删除 headers 解析和赋值**

在 `handleSubmit` 中删除：

```typescript
let headers: Record<string, string> | undefined;
```

以及：

```typescript
if (headersInput.value.trim()) {
  headers = JSON.parse(headersInput.value);
}
```

同时修改 config 构建，将：

```typescript
const config: MCPClientConfig = {
  ...formData.value,
  args,
  headers,
  env
};
```

改为：

```typescript
const config: MCPClientConfig = {
  ...formData.value,
  args,
  env
};
```

- [ ] **Step 5: 修改 handleClose — 删除 headersInput 重置**

删除：

```typescript
headersInput.value = '';
```

- [ ] **Step 6: 删除模板中的"请求头" JsonEditor 表单项**

在 `<template>` 中删除整个"请求头"表单项：

```html
<el-form-item label="请求头">
  <JsonEditor
    v-model="headersInput"
    :rows="3"
    placeholder='JSON格式: {"Content-Type": "application/json"}'
  />
</el-form-item>
```

- [ ] **Step 7: 构建 web-ui 检查类型错误**

```bash
cd front/packages/web-ui && pnpm build
```

预期：构建成功，无类型错误

- [ ] **Step 8: Commit**

```bash
git add front/packages/web-ui/src/views/Tools/components/AddMCPDialog.vue
git commit -m "refactor(mcp): 前端对话框删除 headers 字段，简化配置合并 headers 到 env"
```
