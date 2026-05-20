package clients

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sync/atomic"

	"power-claw-bot/common/interfaces"
)

// HTTPMCPClient HTTP MCP 客户端
type HTTPMCPClient struct {
	*BaseMCPClient
	client   *http.Client
	url      string
	headers  map[string]string
	nextID   atomic.Int64
}

// NewHTTPMCPClient 创建 HTTP MCP 客户端
func NewHTTPMCPClient(config interfaces.MCPClientConfig) (*HTTPMCPClient, error) {
	if config.Url == "" {
		return nil, fmt.Errorf("URL is required for HTTP transport")
	}

	return &HTTPMCPClient{
		BaseMCPClient: NewBaseMCPClient(config),
		client:        &http.Client{},
		url:           config.Url,
		headers:       config.Headers,
	}, nil
}

// Connect 连接
func (c *HTTPMCPClient) Connect() error {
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

	var initResp MCPMessage
	if err := c.sendRequest(initReq, &initResp); err != nil {
		return fmt.Errorf("initialize failed: %w", err)
	}

	if initResp.Error != nil {
		return fmt.Errorf("initialize error: %s", initResp.Error.Message)
	}

	// 发送 notifications/initialized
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
func (c *HTTPMCPClient) Disconnect() {
	if !c.IsConnected() {
		return
	}
	c.setConnected(false)
	c.emit("disconnect")
}

// ListTools 列出工具
func (c *HTTPMCPClient) ListTools() ([]MCPTool, error) {
	req := MCPMessage{
		JSONRPC: "2.0",
		ID:      c.nextID.Add(1),
		Method:  "tools/list",
	}

	var resp MCPMessage
	if err := c.sendRequest(req, &resp); err != nil {
		return nil, err
	}

	if resp.Error != nil {
		return nil, fmt.Errorf("list tools error: %s", resp.Error.Message)
	}

	// 解析工具列表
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
func (c *HTTPMCPClient) CallTool(name string, args map[string]interface{}) (interface{}, error) {
	req := MCPMessage{
		JSONRPC: "2.0",
		ID:      c.nextID.Add(1),
		Method:  "tools/call",
		Params: map[string]interface{}{
			"name":      name,
			"arguments": args,
		},
	}

	var resp MCPMessage
	if err := c.sendRequest(req, &resp); err != nil {
		return nil, err
	}

	if resp.Error != nil {
		return nil, fmt.Errorf("call tool error: %s", resp.Error.Message)
	}

	return resp.Result, nil
}

// ListResources 列出资源
func (c *HTTPMCPClient) ListResources() ([]MCPResource, error) {
	req := MCPMessage{
		JSONRPC: "2.0",
		ID:      c.nextID.Add(1),
		Method:  "resources/list",
	}

	var resp MCPMessage
	if err := c.sendRequest(req, &resp); err != nil {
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
func (c *HTTPMCPClient) ReadResource(uri string) (*MCPResourceContent, error) {
	req := MCPMessage{
		JSONRPC: "2.0",
		ID:      c.nextID.Add(1),
		Method:  "resources/read",
		Params: map[string]interface{}{
			"uri": uri,
		},
	}

	var resp MCPMessage
	if err := c.sendRequest(req, &resp); err != nil {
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
func (c *HTTPMCPClient) Call(callCtx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	return c.CallTool(callCtx.ToolName, args)
}

// sendRequest 发送请求并等待响应
func (c *HTTPMCPClient) sendRequest(req MCPMessage, resp *MCPMessage) error {
	body, err := json.Marshal(req)
	if err != nil {
		return err
	}

	httpReq, err := http.NewRequest("POST", c.url, bytes.NewReader(body))
	if err != nil {
		return err
	}

	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")
	for k, v := range c.headers {
		httpReq.Header.Set(k, v)
	}

	httpResp, err := c.client.Do(httpReq)
	if err != nil {
		return err
	}
	defer httpResp.Body.Close()

	respBody, err := io.ReadAll(httpResp.Body)
	if err != nil {
		return err
	}

	return json.Unmarshal(respBody, resp)
}

// sendNotification 发送通知（无需响应）
func (c *HTTPMCPClient) sendNotification(req MCPMessage) error {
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
