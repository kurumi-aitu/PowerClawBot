package interfaces

import (
	"encoding/json"
	"power-claw-bot/common/messages"
)

// ToolsLibraryType 工具库类型（类型别名，实际定义在 messages 包）
type ToolsLibraryType = messages.ToolsLibraryType

// MCPTransportType MCP 传输类型（类型别名，实际定义在 messages 包）
type MCPTransportType = messages.MCPTransportType

// 常量别名
const (
	ToolsLibraryTypeSystem = messages.ToolsLibraryTypeSystem
	ToolsLibraryTypeMcp    = messages.ToolsLibraryTypeMcp
)

const (
	MCPTransportTypeSTDIO           = messages.MCPTransportTypeSTDIO
	MCPTransportTypeHTTP            = messages.MCPTransportTypeHTTP
	MCPTransportTypeSSE             = messages.MCPTransportTypeSSE
	MCPTransportTypeWEBSOCKET       = messages.MCPTransportTypeWEBSOCKET
	MCPTransportTypeSTREAMABLE_HTTP = messages.MCPTransportTypeSTREAMABLE_HTTP
)

// MCPClientConfig MCP 客户端配置（类型别名，实际定义在 messages 包）
type MCPClientConfig = messages.MCPClientConfig

// McpClientStatus MCP 客户端状态（类型别名，实际定义在 messages 包）
type McpClientStatus = messages.McpClientStatus

// McpServiceInfo MCP 服务信息（类型别名，实际定义在 messages 包）
type McpServiceInfo = messages.McpServiceInfo

// ITools 工具（保留在此包，因为引用了 IToolsLibrary 接口）
type ITools struct {
	// 工具是否启用 (如果为空则默认启用)
	IsEnabled *bool `json:"isEnabled,omitempty"`
	// 工具名称
	Name string `json:"name"`
	// 工具描述
	Describe string `json:"describe"`
	// 工具参数
	Params interface{} `json:"params"` // InputScheme | IParamInfo[]
	// 工具库
	ToolLibrary IToolsLibrary `json:"toolLibrary"`
}

// toolsJson 工具 JSON 序列化结构
type toolsJson struct {
	IsEnabled   *bool           `json:"isEnabled,omitempty"`
	Name        string          `json:"name"`
	Describe    string          `json:"describe"`
	Params      interface{}     `json:"params"`
	ToolLibrary toolLibraryJson `json:"toolLibrary"`
}

// toolLibraryJson 工具库 JSON 序列化结构
type toolLibraryJson struct {
	Name        string           `json:"name"`
	Describe    string           `json:"describe"`
	LibraryType ToolsLibraryType `json:"libraryType"`
}

// MarshalJSON 自定义 JSON 序列化
func (t ITools) MarshalJSON() ([]byte, error) {
	lib := toolLibraryJson{}
	if t.ToolLibrary != nil {
		lib.Name = t.ToolLibrary.GetName()
		lib.Describe = t.ToolLibrary.GetDescribe()
		lib.LibraryType = t.ToolLibrary.GetToolsLibraryType()
	}

	return json.Marshal(toolsJson{
		IsEnabled:   t.IsEnabled,
		Name:        t.Name,
		Describe:    t.Describe,
		Params:      t.Params,
		ToolLibrary: lib,
	})
}

// IToolsLibrary 工具库接口
type IToolsLibrary interface {
	// GetName 获取工具库名称
	GetName() string

	// GetDescribe 获取工具库描述
	GetDescribe() string

	// GetTools 获取工具库工具列表
	GetTools() []ITools

	// GetToolsLibraryType 获取工具库类型
	GetToolsLibraryType() ToolsLibraryType

	// Call 调用工具
	Call(context *ToolCallContext, args map[string]interface{}) (interface{}, error)
}

// IMcpToolsLibrary MCP工具库接口
type IMcpToolsLibrary interface {
	IToolsLibrary

	// GetTransportType 获取 MCP 工具库传输类型
	GetTransportType() MCPTransportType

	// GetConfig 获取 MCP 工具库配置
	GetConfig() MCPClientConfig

	// Connect 连接
	Connect() error

	// Disconnect 断开连接
	Disconnect()

	// IsConnected 是否已连接
	IsConnected() bool
}

// IToolsManager 工具管理器接口
type IToolsManager interface {
	// GetTools 获取已加载的工具
	GetTools() []ITools

	// GetToolLibrarys 获取工具库
	GetToolLibrarys() []IToolsLibrary

	// LoadToolsToMemory 加载工具到内存
	LoadToolsToMemory() error

	// GetTool 加载工具
	GetTool(toolName string) (*ITools, error)

	// ExecuteTool 执行工具
	ExecuteTool(context *ToolCallContext, args map[string]interface{}) (string, error)

	// GetEnabledTools 获取所有启用的工具
	GetEnabledTools() []ITools

	// DisableTool 禁用工具
	DisableTool(toolName string) error

	// EnableTool 启用工具
	EnableTool(toolName string) error

	// GetToolsForAgent 获取智能体工具
	GetToolsForAgent(agent messages.Agent) ([]ITools, error)

	// GetMcpToolsLibrarys 获取 MCP 工具库
	GetMcpToolsLibrarys() []IMcpToolsLibrary

	// AppendMcpClient 添加 MCP 客户端，并且尝试连接
	AppendMcpClient(client MCPClientConfig) (*IMcpToolsLibrary, error)

	// UpdateMcpClient 更新 MCP 服务配置
	UpdateMcpClient(name string, config MCPClientConfig) (bool, error)

	// RemoveMcpClient 删除 MCP 服务
	RemoveMcpClient(name string) (*IMcpToolsLibrary, error)

	// GetMcpClientStatus 获取 MCP 服务状态
	GetMcpClientStatus(name string) (bool, error)

	// GetAllMcpClientStatus 获取所有 MCP 服务状态
	GetAllMcpClientStatus() map[string]McpClientStatus

	// GetAllMcpServices 获取所有 MCP 服务
	GetAllMcpServices() ([]McpServiceInfo, error)
}
