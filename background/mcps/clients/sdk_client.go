package clients

import (
	"context"
	"encoding/json"
	"fmt"
	"power-claw-bot/common/interfaces"
	"strings"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// sdkMCPClient 基于官方 SDK 的 MCP 客户端通用实现
// 通过 mcp.Transport 接口统一支持 stdio、SSE、StreamableHTTP 传输方式
type sdkMCPClient struct {
	*BaseMCPClient
	transport mcp.Transport
	client    *mcp.Client
	session   *mcp.ClientSession
	ctx       context.Context
	cancel    context.CancelFunc
}

// newSDKMCPClient 创建基于 SDK 的客户端
func newSDKMCPClient(config interfaces.MCPClientConfig, transport mcp.Transport) *sdkMCPClient {
	return &sdkMCPClient{
		BaseMCPClient: NewBaseMCPClient(config),
		transport:     transport,
		client: mcp.NewClient(&mcp.Implementation{
			Name:    "power-claw-bot",
			Version: "1.0.0",
		}, nil),
	}
}

// closeSession 关闭当前会话（内部方法）
func (c *sdkMCPClient) closeSession() {
	if c.session != nil {
		c.session.Close()
		c.session = nil
	}
	if c.cancel != nil {
		c.cancel()
		c.cancel = nil
	}
}

// establishSession 建立新会话（内部方法）
// 关闭旧会话 → 建立新连接 → 更新状态
func (c *sdkMCPClient) establishSession() error {
	// 关闭旧 session
	c.closeSession()

	// 设置连接超时，避免无响应时无限等待
	timeout := time.Duration(c.config.Timeout) * time.Second
	if timeout <= 0 {
		timeout = defaultHTTPTimeout
	}
	connectCtx, connectCancel := context.WithTimeout(context.Background(), timeout)
	defer connectCancel()

	// 建立新 session
	session, err := c.client.Connect(connectCtx, c.transport, nil)
	if err != nil {
		c.setConnected(false)
		return fmt.Errorf("establish session failed: %w", err)
	}

	// 连接成功，更新状态
	c.ctx, c.cancel = context.WithCancel(context.Background())
	c.session = session
	c.setConnected(true)
	c.emit("connect")

	return nil
}

// Connect 连接到 MCP 服务端
func (c *sdkMCPClient) Connect() error {
	if c.IsConnected() {
		return nil
	}

	// 建立会话
	if err := c.establishSession(); err != nil {
		return err
	}

	// 加载工具列表
	tools, err := c.ListTools()
	if err != nil {
		c.Disconnect()
		return fmt.Errorf("list tools failed: %w", err)
	}
	c.updateTools(tools)

	return nil
}

// Disconnect 断开连接
func (c *sdkMCPClient) Disconnect() {
	if !c.IsConnected() {
		return
	}

	c.setConnected(false)
	c.closeSession()
	c.emit("disconnect")
}

// ListTools 列出工具
func (c *sdkMCPClient) ListTools() ([]MCPTool, error) {
	if c.session == nil {
		return nil, fmt.Errorf("not connected")
	}

	var tools []MCPTool
	// 使用 SDK 的分页迭代器，自动处理所有分页
	for tool, err := range c.session.Tools(c.ctx, nil) {
		if err != nil {
			return nil, fmt.Errorf("list tools error: %w", err)
		}
		// 将 SDK 的 Tool 转换为本地 MCPTool
		inputSchema := tool.InputSchema
		tools = append(tools, MCPTool{
			Name:        tool.Name,
			Description: tool.Description,
			InputSchema: inputSchema,
		})
	}

	return tools, nil
}

// reconnectSession 重新初始化会话（复用现有 client 和 transport）
// 当 session 失效（如 session not found）时调用，避免重新建立 HTTP 连接
func (c *sdkMCPClient) reconnectSession() error {
	return c.establishSession()
}

// isSessionError 判断是否为 session 相关错误（需要重新初始化 session）
func isSessionError(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "session not found") ||
		strings.Contains(msg, "client is closing") ||
		strings.Contains(msg, "connection closed")
}

// CallTool 调用工具
func (c *sdkMCPClient) CallTool(name string, args map[string]interface{}) (interface{}, error) {
	if c.session == nil {
		return nil, fmt.Errorf("not connected")
	}

	result, err := c.session.CallTool(c.ctx, &mcp.CallToolParams{
		Name:      name,
		Arguments: args,
	})
	if err != nil {
		// 检查是否为 session 相关错误，尝试重新初始化 session
		if isSessionError(err) {
			if reconnectErr := c.reconnectSession(); reconnectErr == nil {
				// 重新初始化成功，重试调用
				result, err = c.session.CallTool(c.ctx, &mcp.CallToolParams{
					Name:      name,
					Arguments: args,
				})
				if err != nil {
					return nil, fmt.Errorf("call tool error (after reconnect): %w", err)
				}
			} else {
				return nil, fmt.Errorf("call tool error: reconnect failed: %w (original: %v)", reconnectErr, err)
			}
		} else {
			return nil, fmt.Errorf("call tool error: %w", err)
		}
	}

	if result.IsError {
		// 将错误内容提取为字符串
		if len(result.Content) > 0 {
			if tc, ok := result.Content[0].(*mcp.TextContent); ok {
				return nil, fmt.Errorf("tool error: %s", tc.Text)
			}
		}
		return nil, fmt.Errorf("tool call returned error")
	}

	// 将 Content 转换为通用接口
	return contentToInterface(result.Content), nil
}

// ListResources 列出资源
func (c *sdkMCPClient) ListResources() ([]MCPResource, error) {
	if c.session == nil {
		return nil, fmt.Errorf("not connected")
	}

	var resources []MCPResource
	for resource, err := range c.session.Resources(c.ctx, nil) {
		if err != nil {
			return nil, fmt.Errorf("list resources error: %w", err)
		}
		resources = append(resources, MCPResource{
			URI:         resource.URI,
			Name:        resource.Name,
			Description: resource.Description,
			MimeType:    resource.MIMEType,
		})
	}

	return resources, nil
}

// ReadResource 读取资源内容
func (c *sdkMCPClient) ReadResource(uri string) (*MCPResourceContent, error) {
	if c.session == nil {
		return nil, fmt.Errorf("not connected")
	}

	result, err := c.session.ReadResource(c.ctx, &mcp.ReadResourceParams{
		URI: uri,
	})
	if err != nil {
		return nil, fmt.Errorf("read resource error: %w", err)
	}

	if len(result.Contents) == 0 {
		return nil, fmt.Errorf("no content returned from resource")
	}

	rc := result.Contents[0]
	return &MCPResourceContent{
		URI:      rc.URI,
		MimeType: rc.MIMEType,
		Text:     rc.Text,
		Blob:     string(rc.Blob),
	}, nil
}

// Call 调用工具（实现 IToolsLibrary 接口）
func (c *sdkMCPClient) Call(callCtx *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	return c.CallTool(callCtx.ToolName, args)
}

// contentToInterface 将 SDK Content 列表转换为通用格式
func contentToInterface(contents []mcp.Content) interface{} {
	if len(contents) == 0 {
		return nil
	}

	// 如果只有一个文本内容，直接返回字符串
	if len(contents) == 1 {
		if tc, ok := contents[0].(*mcp.TextContent); ok {
			return tc.Text
		}
	}

	// 多个内容或非文本内容，转换为 JSON 友好的格式
	result := make([]map[string]interface{}, 0, len(contents))
	for _, c := range contents {
		// 通过 JSON 序列化/反序列化转换为 map
		data, err := json.Marshal(c)
		if err != nil {
			continue
		}
		var m map[string]interface{}
		if err := json.Unmarshal(data, &m); err != nil {
			continue
		}
		result = append(result, m)
	}

	if len(result) == 1 {
		return result[0]
	}
	return result
}
