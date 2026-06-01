package clients

import (
	"fmt"
	"power-claw-bot/common/interfaces"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// StreamableHTTPMCPClient Streamable HTTP MCP 客户端
// 使用官方 SDK 的 StreamableClientTransport，符合 2025-03-26 版本规范
// POST 发送请求，服务端可通过 SSE 流式推送响应
type StreamableHTTPMCPClient struct {
	*sdkMCPClient
}

// NewStreamableHTTPMCPClient 创建 Streamable HTTP MCP 客户端
func NewStreamableHTTPMCPClient(config interfaces.MCPClientConfig) (*StreamableHTTPMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for streamable HTTP transport")
	}

	httpClient := buildHTTPClient(config.Headers)
	transport := &mcp.StreamableClientTransport{
		Endpoint:   config.Url,
		HTTPClient: httpClient,
	}

	return &StreamableHTTPMCPClient{
		sdkMCPClient: newSDKMCPClient(config, transport),
	}, nil
}

// Connect 连接
func (c *StreamableHTTPMCPClient) Connect() error {
	return c.sdkMCPClient.Connect()
}

// Disconnect 断开连接
func (c *StreamableHTTPMCPClient) Disconnect() {
	c.sdkMCPClient.Disconnect()
}
