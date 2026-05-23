package clients

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"power-claw-bot/common/interfaces"
	"sync"
	"sync/atomic"
)

// StreamableHTTPMCPClient Streamable HTTP MCP 客户端
// POST 发送请求，响应体以流式 JSON 逐行返回（每行一个完整 JSON 对象）
type StreamableHTTPMCPClient struct {
	*BaseMCPClient
	client  *http.Client
	url     string
	headers map[string]string
	nextID  atomic.Int64
	mu      sync.Mutex
	pending map[int64]chan MCPMessage
}

// NewStreamableHTTPMCPClient 创建 Streamable HTTP MCP 客户端
func NewStreamableHTTPMCPClient(config interfaces.MCPClientConfig) (*StreamableHTTPMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for streamable HTTP transport")
	}

	return &StreamableHTTPMCPClient{
		BaseMCPClient: NewBaseMCPClient(config),
		client:        &http.Client{},
		url:           config.Url,
		headers:       config.Headers,
		pending:        make(map[int64]chan MCPMessage),
	}, nil
}

// Connect 连接
func (c *StreamableHTTPMCPClient) Connect() error {
	if c.IsConnected() {
		return nil
	}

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
		return fmt.Errorf("initialize failed: %w", err)
	}

	if initResp.Error != nil {
		return fmt.Errorf("initialize error: %s", initResp.Error.Message)
	}

	// 发送 notifications/initialized 通知
	notifyReq := MCPMessage{
		JSONRPC: "2.0",
		Method:  "notifications/initialized",
	}
	c.sendNotification(notifyReq)

	c.setConnected(true)
	c.emit("connect")

	// 加载工具列表
	tools, err := c.ListTools()
	if err != nil {
		c.setConnected(false)
		return fmt.Errorf("list tools failed: %w", err)
	}
	c.updateTools(tools)

	return nil
}

// Disconnect 断开连接
func (c *StreamableHTTPMCPClient) Disconnect() {
	if !c.IsConnected() {
		return
	}

	c.setConnected(false)
	c.emit("disconnect")
}

// ListTools 列出工具
func (c *StreamableHTTPMCPClient) ListTools() ([]MCPTool, error) {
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
func (c *StreamableHTTPMCPClient) CallTool(name string, args map[string]interface{}) (interface{}, error) {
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
func (c *StreamableHTTPMCPClient) ListResources() ([]MCPResource, error) {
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
func (c *StreamableHTTPMCPClient) ReadResource(uri string) (*MCPResourceContent, error) {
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
func (c *StreamableHTTPMCPClient) Call(callCtx *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	return c.CallTool(callCtx.ToolName, args)
}

// sendAndWait 发送 POST 请求并逐行读取流式响应，找到对应 ID 的消息后返回
func (c *StreamableHTTPMCPClient) sendAndWait(req MCPMessage) (MCPMessage, error) {
	body, err := json.Marshal(req)
	if err != nil {
		return MCPMessage{}, err
	}

	httpReq, err := http.NewRequest("POST", c.url, bytes.NewReader(body))
	if err != nil {
		return MCPMessage{}, err
	}

	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")
	for k, v := range c.headers {
		httpReq.Header.Set(k, v)
	}

	httpResp, err := c.client.Do(httpReq)
	if err != nil {
		return MCPMessage{}, err
	}
	defer httpResp.Body.Close()

	// 逐行读取流式响应，每行是一个完整的 JSON-RPC 消息
	return c.readStreamResponse(httpResp.Body, req.ID)
}

// readStreamResponse 从流式响应体中逐行读取，直到找到目标 ID 的响应
func (c *StreamableHTTPMCPClient) readStreamResponse(body io.Reader, reqID interface{}) (MCPMessage, error) {
	scanner := bufio.NewScanner(body)

	for scanner.Scan() {
		line := scanner.Text()
		if line == "" {
			continue
		}

		var msg MCPMessage
		if err := json.Unmarshal([]byte(line), &msg); err != nil {
			continue
		}

		// 检查 ID 匹配：服务端可能返回 float64
		if msg.ID == nil {
			continue
		}

		matched := false
		switch rid := reqID.(type) {
		case int64:
			if fid, ok := msg.ID.(float64); ok {
				matched = int64(fid) == rid
			}
		}

		if matched {
			// 分发给仍在等待的 pending channel（如果有）
			if fid, ok := msg.ID.(float64); ok {
				c.mu.Lock()
				ch, exists := c.pending[int64(fid)]
				c.mu.Unlock()
				if exists {
					ch <- msg
				}
			}
			return msg, nil
		}
	}

	if err := scanner.Err(); err != nil {
		return MCPMessage{}, fmt.Errorf("read stream response failed: %w", err)
	}

	return MCPMessage{}, fmt.Errorf("stream ended without matching response")
}

// sendNotification 发送通知（无需等待响应）
func (c *StreamableHTTPMCPClient) sendNotification(req MCPMessage) error {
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
