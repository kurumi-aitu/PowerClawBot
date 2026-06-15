package messages

// ToolsLibraryType 工具库类型
type ToolsLibraryType string

const (
	// ToolsLibraryTypeSystem 系统工具库
	ToolsLibraryTypeSystem ToolsLibraryType = "system"
	// ToolsLibraryTypeMcp MCP工具库
	ToolsLibraryTypeMcp ToolsLibraryType = "mcp"
)

// MCPTransportType MCP 传输类型
type MCPTransportType string

const (
	// MCPTransportTypeSTDIO 标准输入输出
	MCPTransportTypeSTDIO MCPTransportType = "stdio"
	// MCPTransportTypeHTTP HTTP 传输
	MCPTransportTypeHTTP MCPTransportType = "http"
	// MCPTransportTypeSSE SSE 传输
	MCPTransportTypeSSE MCPTransportType = "sse"
	// MCPTransportTypeWEBSOCKET WebSocket 传输
	MCPTransportTypeWEBSOCKET MCPTransportType = "websocket"
	// MCPTransportTypeSTREAMABLE_HTTP 可流 HTTP 传输
	MCPTransportTypeSTREAMABLE_HTTP MCPTransportType = "streamable_http"
)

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

// Tools 工具
type Tools struct {
	// 工具是否启用 (如果为空则默认启用)
	IsEnabled bool `json:"isEnabled"`
	// 工具名称
	Name string `json:"name"`
	// 工具描述
	Describe string `json:"describe"`
	// 工具参数
	Params interface{} `json:"params"` // InputScheme | IParamInfo[]
	// 工具库
	ToolLibraryName string `json:"toolLibraryName,omitempty"`
}

// McpClientStatus MCP 客户端状态
type McpClientStatus struct {
	Connected bool   `json:"connected"`
	Error     string `json:"error,omitempty"`
}

// McpServiceInfo MCP 服务信息
type McpServiceInfo struct {
	Name   string          `json:"name"`
	Config MCPClientConfig `json:"config"`
	Status McpClientStatus `json:"status"`
}
