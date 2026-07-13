package clients

import (
	"encoding/json"
	"fmt"
	"net/url"
	"power-claw-bot/common/interfaces"
	"sync"
	"sync/atomic"

	"golang.org/x/net/websocket"
)

// WebSocketMCPClient WebSocket MCP 客户端
// 通过 WebSocket 全双工通道发送请求和接收响应
type WebSocketMCPClient struct {
	*BaseMCPClient
	wsURL string
	conn  *websocket.Conn
	nextID  atomic.Int64
	mu      sync.Mutex
	pending map[int64]chan MCPMessage
}

// NewWebSocketMCPClient 创建 WebSocket MCP 客户端
func NewWebSocketMCPClient(config interfaces.MCPClientConfig) (*WebSocketMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for WebSocket transport")
	}

	// 校验 URL scheme（支持 ws:// 和 wss://，也允许传 http:// 自动转换）
	u, err := url.Parse(config.Url)
	if err != nil {
		return nil, fmt.Errorf("invalid WebSocket URL: %w", err)
	}
	switch u.Scheme {
	case "http":
		u.Scheme = "ws"
	case "https":
		u.Scheme = "wss"
	case "ws", "wss":
		// 无需转换
	default:
		return nil, fmt.Errorf("unsupported WebSocket URL scheme: %s", u.Scheme)
	}

	return &WebSocketMCPClient{
		BaseMCPClient: NewBaseMCPClient(config),
		wsURL:         u.String(),
		pending:       make(map[int64]chan MCPMessage),
	}, nil
}

// Fork 用叠加后的环境变量创建新的 WebSocket 客户端实例并连接
func (c *WebSocketMCPClient) Fork(envs map[string]string) (interfaces.IToolsLibrary, error) {
	newClient, err := NewWebSocketMCPClient(mergeEnvs(c.config, envs))
	if err != nil {
		return nil, err
	}
	if err := newClient.Connect(); err != nil {
		return nil, err
	}
	return newClient, nil
}

// Connect 连接
func (c *WebSocketMCPClient) Connect() error {
	if c.IsConnected() {
		return nil
	}

	// 构建 WebSocket 配置
	origin := "http://localhost"
	wsConfig, err := websocket.NewConfig(c.wsURL, origin)
	if err != nil {
		return fmt.Errorf("create WebSocket config failed: %w", err)
	}

	for k, v := range c.config.Env {
		wsConfig.Header.Set(k, v)
	}

	conn, err := websocket.DialConfig(wsConfig)
	if err != nil {
		return fmt.Errorf("WebSocket dial failed: %w", err)
	}
	c.conn = conn
	c.setConnected(true)

	// 启动读取协程
	go c.readLoop()

	// 发送 initialize 请求
	initReq := MCPMessage{
		JSONRPC: "2.0",
		ID:      c.nextID.Add(1),
		Method:  "initialize",
		Params: map[string]interface{}{
			"protocolVersion": "2024-11-05",
			"capabilities":    map[string]interface{}{},
			"clientInfo": map[string]interface{}{
				"name":    "mcp-client-go",
				"version": "1.0.0",
			},
		},
	}

	initResp, err := c.sendAndWait(initReq)
	if err != nil {
		c.Disconnect()
		return fmt.Errorf("initialize failed: %w", err)
	}

	if initResp.Error != nil {
		c.Disconnect()
		return fmt.Errorf("initialize error: %s", initResp.Error.Message)
	}

	// 发送 notifications/initialized 通知
	notifyReq := MCPMessage{
		JSONRPC: "2.0",
		Method:  "notifications/initialized",
	}
	c.sendNotification(notifyReq)

	c.emit("connect")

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
func (c *WebSocketMCPClient) Disconnect() {
	if !c.IsConnected() {
		return
	}

	c.setConnected(false)

	if c.conn != nil {
		c.conn.Close()
		c.conn = nil
	}

	c.emit("disconnect")
}

// ListTools 列出工具
func (c *WebSocketMCPClient) ListTools() ([]MCPTool, error) {
	req := MCPMessage{
		JSONRPC: "2.0",
		ID:      c.nextID.Add(1),
		Method:  "tools/list",
	}

	resp, err := c.sendAndWait(req)
	if err != nil {
		return nil, err
	}

	if resp.Error != nil {
		return nil, fmt.Errorf("list tools error: %s", resp.Error.Message)
	}

	resultBytes, err := json.Marshal(resp.Result)
	if err != nil {
		return nil, err
	}

	var result struct {
		Tools []MCPTool `json:"tools"`
	}
	if err := json.Unmarshal(resultBytes, &result); err != nil {
		return nil, err
	}

	return result.Tools, nil
}

// CallTool 调用工具
func (c *WebSocketMCPClient) CallTool(name string, args map[string]interface{}) (interface{}, error) {
	req := MCPMessage{
		JSONRPC: "2.0",
		ID:      c.nextID.Add(1),
		Method:  "tools/call",
		Params: map[string]interface{}{
			"name":      name,
			"arguments": args,
		},
	}

	resp, err := c.sendAndWait(req)
	if err != nil {
		return nil, err
	}

	if resp.Error != nil {
		return nil, fmt.Errorf("call tool error: %s", resp.Error.Message)
	}

	return resp.Result, nil
}

// ListResources 列出资源
func (c *WebSocketMCPClient) ListResources() ([]MCPResource, error) {
	req := MCPMessage{
		JSONRPC: "2.0",
		ID:      c.nextID.Add(1),
		Method:  "resources/list",
	}

	resp, err := c.sendAndWait(req)
	if err != nil {
		return nil, err
	}

	if resp.Error != nil {
		return nil, fmt.Errorf("list resources error: %s", resp.Error.Message)
	}

	resultBytes, err := json.Marshal(resp.Result)
	if err != nil {
		return nil, err
	}

	var result struct {
		Resources []MCPResource `json:"resources"`
	}
	if err := json.Unmarshal(resultBytes, &result); err != nil {
		return nil, err
	}

	return result.Resources, nil
}

// ReadResource 读取资源内容
func (c *WebSocketMCPClient) ReadResource(uri string) (*MCPResourceContent, error) {
	req := MCPMessage{
		JSONRPC: "2.0",
		ID:      c.nextID.Add(1),
		Method:  "resources/read",
		Params: map[string]interface{}{
			"uri": uri,
		},
	}

	resp, err := c.sendAndWait(req)
	if err != nil {
		return nil, err
	}

	if resp.Error != nil {
		return nil, fmt.Errorf("read resource error: %s", resp.Error.Message)
	}

	resultBytes, err := json.Marshal(resp.Result)
	if err != nil {
		return nil, err
	}

	var result struct {
		Contents []MCPResourceContent `json:"contents"`
	}
	if err := json.Unmarshal(resultBytes, &result); err != nil {
		return nil, err
	}

	if len(result.Contents) == 0 {
		return nil, fmt.Errorf("no content returned from resource")
	}

	return &result.Contents[0], nil
}

// Call 调用工具（实现 IToolsLibrary 接口）
func (c *WebSocketMCPClient) Call(callCtx *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	return c.CallTool(callCtx.ToolName, args)
}

// sendAndWait 发送请求并等待 WebSocket 响应
func (c *WebSocketMCPClient) sendAndWait(req MCPMessage) (MCPMessage, error) {
	id, ok := req.ID.(int64)
	if !ok {
		return MCPMessage{}, fmt.Errorf("invalid request ID")
	}

	ch := make(chan MCPMessage, 1)
	c.mu.Lock()
	c.pending[id] = ch
	c.mu.Unlock()

	defer func() {
		c.mu.Lock()
		delete(c.pending, id)
		c.mu.Unlock()
	}()

	if err := c.sendMessage(req); err != nil {
		return MCPMessage{}, err
	}

	resp := <-ch
	return resp, nil
}

// sendMessage 通过 WebSocket 发送一条消息
func (c *WebSocketMCPClient) sendMessage(req MCPMessage) error {
	body, err := json.Marshal(req)
	if err != nil {
		return err
	}

	c.mu.Lock()
	defer c.mu.Unlock()

	return websocket.Message.Send(c.conn, string(body))
}

// sendNotification 发送通知（不需要等待响应）
func (c *WebSocketMCPClient) sendNotification(req MCPMessage) error {
	return c.sendMessage(req)
}

// readLoop 持续从 WebSocket 读取消息，将响应分发给对应 pending channel
func (c *WebSocketMCPClient) readLoop() {
	for c.IsConnected() {
		var raw string
		if err := websocket.Message.Receive(c.conn, &raw); err != nil {
			break
		}

		if raw == "" {
			continue
		}

		var msg MCPMessage
		if err := json.Unmarshal([]byte(raw), &msg); err != nil {
			continue
		}

		// 将响应分发给对应的等待 channel
		if msg.ID != nil {
			if id, ok := msg.ID.(float64); ok {
				c.mu.Lock()
				ch, exists := c.pending[int64(id)]
				c.mu.Unlock()

				if exists {
					ch <- msg
				}
			}
		}
	}
}
