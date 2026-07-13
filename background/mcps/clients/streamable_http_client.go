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

	httpClient := buildHTTPClient(config.Env, config.Timeout)
	transport := &mcp.StreamableClientTransport{
		Endpoint:             config.Url,
		HTTPClient:           httpClient,
		DisableStandaloneSSE: true, // 禁用 standalone SSE 流，避免不支持 GET 的服务端导致连接超时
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
