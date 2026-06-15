package clients

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	"sync"
)

// MCPClientFactoryFunc MCP 客户端工厂函数类型（用于 Fork 时创建新实例）
type MCPClientFactoryFunc func(config interfaces.MCPClientConfig) (MCPClient, error)

// BaseMCPClient MCP 客户端基类
type BaseMCPClient struct {
	config        interfaces.MCPClientConfig
	id            string
	name          string
	describe      string
	tools         []interfaces.ITools
	connected     bool
	transportType interfaces.MCPTransportType
	eventHandlers map[string][]func(...interface{})
	mu            sync.RWMutex
	// 工厂函数，用于 Fork 时创建新实例
	factory MCPClientFactoryFunc
}

// NewBaseMCPClient 创建 MCP 客户端基类
func NewBaseMCPClient(config interfaces.MCPClientConfig) *BaseMCPClient {
	return &BaseMCPClient{
		config:        config,
		id:            config.ID,
		name:          config.Name,
		describe:      config.Describe,
		transportType: config.TransportType,
		tools:         make([]interfaces.ITools, 0),
		eventHandlers: make(map[string][]func(...interface{})),
	}
}

// SetFactory 设置工厂函数
func (c *BaseMCPClient) SetFactory(factory MCPClientFactoryFunc) {
	c.factory = factory
}

// GetId 获取工具库 ID
func (c *BaseMCPClient) GetId() string {
	return c.id
}

// GetName 获取工具库名称
func (c *BaseMCPClient) GetName() string {
	return c.name
}

// GetDescribe 获取工具库描述
func (c *BaseMCPClient) GetDescribe() string {
	return c.describe
}

// GetTools 获取工具库工具列表
func (c *BaseMCPClient) GetTools() []interfaces.ITools {
	return c.tools
}

// GetToolsLibraryType 获取工具库类型
func (c *BaseMCPClient) GetToolsLibraryType() interfaces.ToolsLibraryType {
	return interfaces.ToolsLibraryTypeMcp
}

// GetTransportType 获取 MCP 工具库传输类型
func (c *BaseMCPClient) GetTransportType() interfaces.MCPTransportType {
	return c.transportType
}

// GetConfig 获取 MCP 工具库配置
func (c *BaseMCPClient) GetConfig() interfaces.MCPClientConfig {
	return c.config
}

// IsConnected 是否已连接
func (c *BaseMCPClient) IsConnected() bool {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.connected
}

// setConnected 设置连接状态
func (c *BaseMCPClient) setConnected(connected bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.connected = connected
}

// On 监听事件
func (c *BaseMCPClient) On(event string, callback func(...interface{})) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.eventHandlers[event] = append(c.eventHandlers[event], callback)
}

// Off 取消监听事件
func (c *BaseMCPClient) Off(event string, callback func(...interface{})) {
	c.mu.Lock()
	defer c.mu.Unlock()
	handlers := c.eventHandlers[event]
	for i, h := range handlers {
		// 函数比较使用指针
		if fmt.Sprintf("%p", h) == fmt.Sprintf("%p", callback) {
			c.eventHandlers[event] = append(handlers[:i], handlers[i+1:]...)
			break
		}
	}
}

// emit 触发事件
func (c *BaseMCPClient) emit(event string, args ...interface{}) {
	c.mu.RLock()
	handlers := c.eventHandlers[event]
	c.mu.RUnlock()

	for _, handler := range handlers {
		handler(args...)
	}
}

// Call 调用工具（基类默认实现，子类应覆盖）
func (c *BaseMCPClient) Call(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	return nil, fmt.Errorf("Call 方法未实现")
}

// updateTools 更新工具列表
func (c *BaseMCPClient) updateTools(mcpTools []MCPTool) {
	tools := make([]interfaces.ITools, len(mcpTools))
	for i, tool := range mcpTools {
		tools[i] = interfaces.ITools{
			Name:        tool.Name,
			Describe:    tool.Description,
			Params:      tool.InputSchema,
			ToolLibrary: c,
		}
	}
	c.tools = tools
}

// Fork 分叉工具库
// 根据传输类型选择不同的 Fork 策略：
// - HTTP/SSE/Streamable HTTP: 复用连接，修改 Header
// - STDIO/WebSocket: 创建新实例
func (c *BaseMCPClient) Fork(envs map[string]string) interfaces.IToolsLibrary {
	// 合并环境变量
	newConfig := mergeConfig(c.config, envs)

	// 对于 HTTP 类型，直接修改 Header 即可
	if c.isHTTPType() {
		return c.forkWithNewHeaders(newConfig)
	}

	// 对于其他类型，使用工厂函数创建新实例
	if c.factory != nil {
		newClient, err := c.factory(newConfig)
		if err == nil {
			return newClient
		}
	}

	// 降级：返回自身
	return c
}

// isHTTPType 判断是否是 HTTP 类型传输
func (c *BaseMCPClient) isHTTPType() bool {
	return c.transportType == interfaces.MCPTransportTypeHTTP ||
		c.transportType == interfaces.MCPTransportTypeSSE ||
		c.transportType == interfaces.MCPTransportTypeSTREAMABLE_HTTP
}

// forkWithNewHeaders 创建带有新环境变量的 HTTP 客户端（子类应覆盖）
func (c *BaseMCPClient) forkWithNewHeaders(newConfig interfaces.MCPClientConfig) interfaces.IToolsLibrary {
	// 基类默认实现：使用工厂函数
	if c.factory != nil {
		newClient, err := c.factory(newConfig)
		if err == nil {
			return newClient
		}
	}
	return c
}

// mergeConfig 合并环境变量到配置中
func mergeConfig(config interfaces.MCPClientConfig, envs map[string]string) interfaces.MCPClientConfig {
	newConfig := config
	if newConfig.Env == nil {
		newConfig.Env = make(map[string]string)
	}
	// 复制原有环境变量
	for k, v := range config.Env {
		newConfig.Env[k] = v
	}
	// 合并新环境变量（覆盖）
	for k, v := range envs {
		newConfig.Env[k] = v
	}
	return newConfig
}
