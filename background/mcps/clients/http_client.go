package clients

import (
	"fmt"
	"power-claw-bot/common/interfaces"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// HTTPMCPClient HTTP MCP 客户端
// 使用官方 SDK 的 StreamableClientTransport 实现 HTTP 传输
// HTTP 传输与 StreamableHTTP 本质相同，统一使用 StreamableClientTransport
type HTTPMCPClient struct {
	*sdkMCPClient
}

// NewHTTPMCPClient 创建 HTTP MCP 客户端
func NewHTTPMCPClient(config interfaces.MCPClientConfig) (*HTTPMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for HTTP transport")
	}

	httpClient := buildHTTPClient(config.Env, config.Timeout)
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
