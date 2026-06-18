package clients

import (
	"fmt"
	"net/http"
	"power-claw-bot/common/interfaces"
	"time"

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

	httpClient := buildHTTPClient(config.Env, config.Timeout)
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

// defaultHTTPTimeout 默认 HTTP 超时时间（10 秒）
const defaultHTTPTimeout = 10 * time.Second

// buildHTTPClient 创建带自定义请求头和超时的 HTTP 客户端
// env 中所有键值对同时作为 HTTP 请求头注入
// timeout 为超时秒数，小于等于 0 时使用默认值 10 秒
//
// 注意：不设置 http.Client.Timeout，因为该超时覆盖整个请求生命周期（包括读取响应体），
// 对 SSE 长连接不友好。改为在 Transport 层设置 ResponseHeaderTimeout（仅等待响应头超时）。
func buildHTTPClient(env map[string]string, timeout int) *http.Client {
	duration := defaultHTTPTimeout
	if timeout > 0 {
		duration = time.Duration(timeout) * time.Second
	}

	// 创建独立的 Transport，避免修改全局 http.DefaultTransport
	baseTransport := &http.Transport{
		DialContext:           http.DefaultTransport.(*http.Transport).DialContext,
		ForceAttemptHTTP2:     true,
		MaxIdleConns:          100,
		IdleConnTimeout:       90 * time.Second,
		TLSHandshakeTimeout:  10 * time.Second,
		ResponseHeaderTimeout: duration, // 仅等待响应头超时，不限制响应体读取
	}

	var roundTripper http.RoundTripper = baseTransport
	if len(env) > 0 {
		roundTripper = &headerTransport{
			base:    baseTransport,
			headers: env,
		}
	}

	return &http.Client{Transport: roundTripper}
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
