package clients

import (
	"fmt"
	"net/http"
	"power-claw-bot/common/interfaces"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// SSEMCPClient SSE（Server-Sent Events）MCP 客户端
type SSEMCPClient struct {
	*sdkMCPClient
}

// NewSSEMCPClient 创建 SSE MCP 客户端
func NewSSEMCPClient(config interfaces.MCPClientConfig) (*SSEMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for SSE transport")
	}

	httpClient := buildHTTPClient(config.Env)
	transport := &mcp.SSEClientTransport{
		Endpoint:   config.Url,
		HTTPClient: httpClient,
	}

	return &SSEMCPClient{
		sdkMCPClient: newSDKMCPClient(config, transport),
	}, nil
}

// Fork 用叠加后的环境变量创建新的 SSE 客户端实例并连接
func (c *SSEMCPClient) Fork(envs map[string]string) (interfaces.IToolsLibrary, error) {
	newClient, err := NewSSEMCPClient(mergeEnvs(c.config, envs))
	if err != nil {
		return nil, err
	}
	if err := newClient.Connect(); err != nil {
		return nil, err
	}
	return newClient, nil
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
// env 中所有键值对同时作为 HTTP 请求头注入
func buildHTTPClient(env map[string]string) *http.Client {
	if len(env) == 0 {
		return &http.Client{}
	}

	return &http.Client{
		Transport: &headerTransport{
			base:    http.DefaultTransport,
			headers: env,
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
