package clients

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	"sync"
)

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

// Fork 基类默认实现：返回自身（各子类应覆盖此方法）
func (c *BaseMCPClient) Fork(_ map[string]string) (interfaces.IToolsLibrary, error) {
	return c, nil
}

// mergeEnvs 将外部 envs 叠加到 config.Env 上，返回合并后的新配置。
// 优先级：原有 config.Env 字段 < 传入 envs（传入值覆盖同名原有值）。
func mergeEnvs(config interfaces.MCPClientConfig, envs map[string]string) interfaces.MCPClientConfig {
	newConfig := config
	merged := make(map[string]string, len(config.Env)+len(envs))
	for k, v := range config.Env {
		merged[k] = v
	}
	for k, v := range envs {
		merged[k] = v
	}
	newConfig.Env = merged
	return newConfig
}
