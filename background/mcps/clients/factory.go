package clients

import (
	"fmt"

	"power-claw-bot/common/interfaces"
	"power-claw-bot/env"
)

// MCPClientFactory MCP 客户端工厂
type MCPClientFactory struct{}

// CreateClient 创建 MCP 客户端
func (f *MCPClientFactory) CreateClient(baseDir string, config interfaces.MCPClientConfig, envManager *env.EnvManager) (MCPClient, error) {
	switch config.TransportType {
	case interfaces.MCPTransportTypeSTDIO:
		return NewStdioMCPClient(baseDir, config, envManager)

	case interfaces.MCPTransportTypeHTTP:
		return NewHTTPMCPClient(config)

	case interfaces.MCPTransportTypeSSE:
		return NewSSEMCPClient(config)

	case interfaces.MCPTransportTypeWEBSOCKET:
		return NewWebSocketMCPClient(config)

	case interfaces.MCPTransportTypeSTREAMABLE_HTTP:
		return NewStreamableHTTPMCPClient(config)

	default:
		return nil, fmt.Errorf("unsupported transport type: %s", config.TransportType)
	}
}
