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
		// SSE 使用 HTTP 客户端（简化实现）
		return NewHTTPMCPClient(config)

	case interfaces.MCPTransportTypeWEBSOCKET:
		// WebSocket 使用 HTTP 客户端（简化实现）
		return NewHTTPMCPClient(config)

	case interfaces.MCPTransportTypeSTREAMABLE_HTTP:
		// Streamable HTTP 使用 HTTP 客户端
		return NewHTTPMCPClient(config)

	default:
		return nil, fmt.Errorf("unsupported transport type: %s", config.TransportType)
	}
}
