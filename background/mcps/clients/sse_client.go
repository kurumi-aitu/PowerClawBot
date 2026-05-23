package clients

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"power-claw-bot/common/interfaces"
	"strings"
	"sync"
	"sync/atomic"
)

// SSEMCPClient SSE（Server-Sent Events）MCP 客户端
// 发送请求使用普通 POST，接收服务端推送事件使用 SSE 长连接
type SSEMCPClient struct {
	*BaseMCPClient
	client  *http.Client
	url     string
	headers map[string]string
	nextID  atomic.Int64
	mu      sync.Mutex
	pending map[int64]chan MCPMessage
	sseResp *http.Response
}

// NewSSEMCPClient 创建 SSE MCP 客户端
func NewSSEMCPClient(config interfaces.MCPClientConfig) (*SSEMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for SSE transport")
	}

	return &SSEMCPClient{
		BaseMCPClient: NewBaseMCPClient(config),
		client:        &http.Client{},
		url:           config.Url,
		headers:       config.Headers,
		pending:       make(map[int64]chan MCPMessage),
	}, nil
}

// Connect 连接
func (c *SSEMCPClient) Connect() error {
	if c.IsConnected() {
		return nil
	}

	// 建立 SSE 长连接，用于接收服务端推送
	sseReq, err := http.NewRequest("GET", c.url, nil)
	if err != nil {
		return fmt.Errorf("create SSE request failed: %w", err)
	}
	sseReq.Header.Set("Accept", "text/event-stream")
	sseReq.Header.Set("Cache-Control", "no-cache")
	for k, v := range c.headers {
		sseReq.Header.Set(k, v)
	}

	sseResp, err := c.client.Do(sseReq)
	if err != nil {
		return fmt.Errorf("SSE connect failed: %w", err)
	}
	c.sseResp = sseResp

	c.setConnected(true)

	// 启动 SSE 读取协程
	go c.sseReadLoop(sseResp.Body)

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
func (c *SSEMCPClient) Disconnect() {
	if !c.IsConnected() {
		return
	}

	c.setConnected(false)

	if c.sseResp != nil {
		c.sseResp.Body.Close()
		c.sseResp = nil
	}

	c.emit("disconnect")
}

// ListTools 列出工具
func (c *SSEMCPClient) ListTools() ([]MCPTool, error) {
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
func (c *SSEMCPClient) CallTool(name string, args map[string]interface{}) (interface{}, error) {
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
func (c *SSEMCPClient) ListResources() ([]MCPResource, error) {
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
func (c *SSEMCPClient) ReadResource(uri string) (*MCPResourceContent, error) {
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
func (c *SSEMCPClient) Call(callCtx *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	return c.CallTool(callCtx.ToolName, args)
}

// sendAndWait 通过 POST 发送请求，在 pending 中等待 SSE 推回的响应
func (c *SSEMCPClient) sendAndWait(req MCPMessage) (MCPMessage, error) {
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

	if err := c.sendPost(req); err != nil {
		return MCPMessage{}, err
	}

	resp := <-ch
	return resp, nil
}

// sendPost 通过 POST 发送消息
func (c *SSEMCPClient) sendPost(req MCPMessage) error {
	body, err := json.Marshal(req)
	if err != nil {
		return err
	}

	httpReq, err := http.NewRequest("POST", c.url, bytes.NewReader(body))
	if err != nil {
		return err
	}

	httpReq.Header.Set("Content-Type", "application/json")
	for k, v := range c.headers {
		httpReq.Header.Set(k, v)
	}

	httpResp, err := c.client.Do(httpReq)
	if err != nil {
		return err
	}
	defer httpResp.Body.Close()

	return nil
}

// sendNotification 发送通知（不需要等待响应）
func (c *SSEMCPClient) sendNotification(req MCPMessage) error {
	return c.sendPost(req)
}

// sseReadLoop 持续读取 SSE 流中的事件，将响应分发给对应 pending channel
func (c *SSEMCPClient) sseReadLoop(body io.ReadCloser) {
	defer body.Close()

	scanner := bufio.NewScanner(body)
	var dataLines []string

	for c.IsConnected() && scanner.Scan() {
		line := scanner.Text()

		if line == "" {
			// 空行表示事件结束，处理已收集的 data
			if len(dataLines) > 0 {
				data := strings.Join(dataLines, "\n")
				dataLines = dataLines[:0]

				var msg MCPMessage
				if err := json.Unmarshal([]byte(data), &msg); err != nil {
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
			continue
		}

		// 解析 SSE 行：只处理 data: 开头的内容
		if strings.HasPrefix(line, "data:") {
			dataLines = append(dataLines, strings.TrimPrefix(line, "data:"))
		}
	}
}
