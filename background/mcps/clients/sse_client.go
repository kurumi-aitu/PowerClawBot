package clients

import (
	"fmt"
	"net/http"
	"power-claw-bot/common/interfaces"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// SSEMCPClient SSE（Server-Sent Events）MCP 客户端
// 使用官方 SDK 的 SSEClientTransport，符合 2024-11-05 版本规范
type SSEMCPClient struct {
	*sdkMCPClient
}

// NewSSEMCPClient 创建 SSE MCP 客户端
func NewSSEMCPClient(config interfaces.MCPClientConfig) (*SSEMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for SSE transport")
	}

	httpClient := buildHTTPClient(config.Headers)
	transport := &mcp.SSEClientTransport{
		Endpoint:   config.Url,
		HTTPClient: httpClient,
	}

	return &SSEMCPClient{
		sdkMCPClient: newSDKMCPClient(config, transport),
	}, nil
}

// Fork 用叠加后的环境变量创建新的 SSE 客户端实例
func (c *SSEMCPClient) Fork(envs map[string]string) interfaces.IToolsLibrary {
	newClient, err := NewSSEMCPClient(mergeEnvs(c.config, envs))
	if err != nil {
		return c
	}
	return newClient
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
// 通过 Transport 包装注入固定请求头
func buildHTTPClient(headers map[string]string) *http.Client {
	if len(headers) == 0 {
		return &http.Client{}
	}

	return &http.Client{
		Transport: &headerTransport{
			base:    http.DefaultTransport,
			headers: headers,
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
