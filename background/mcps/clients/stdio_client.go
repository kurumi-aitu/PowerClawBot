package clients

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"os/exec"
	"sync"
	"sync/atomic"

	"power-claw-bot/common/interfaces"
	"power-claw-bot/env"
)

// StdioMCPClient 标准输入输出 MCP 客户端
type StdioMCPClient struct {
	*BaseMCPClient
	baseDir    string
	cmd        *exec.Cmd
	stdin      io.WriteCloser
	stdout     io.ReadCloser
	scanner    *bufio.Scanner
	envManager *env.EnvManager
	mu         sync.Mutex
	nextID     atomic.Int64
	pending    map[int64]chan MCPMessage
}

// NewStdioMCPClient 创建标准输入输出 MCP 客户端
func NewStdioMCPClient(baseDir string, config interfaces.MCPClientConfig, envManager *env.EnvManager) (*StdioMCPClient, error) {
	if config.Command == "" {
		return nil, fmt.Errorf("command is required for stdio transport")
	}

	return &StdioMCPClient{
		BaseMCPClient: NewBaseMCPClient(config),
		baseDir:       baseDir,
		envManager:    envManager,
		pending:       make(map[int64]chan MCPMessage),
	}, nil
}

// Connect 连接
func (c *StdioMCPClient) Connect() error {
	if c.IsConnected() {
		return nil
	}

	// 检测环境依赖
	if err := c.checkDependency(); err != nil {
		return fmt.Errorf("check dependency failed: %w", err)
	}

	// 启动进程
	c.cmd = exec.Command(c.config.Command, c.config.Args...)
	c.cmd.Dir = c.baseDir

	// 设置环境变量
	if len(c.config.Env) > 0 {
		env := make([]string, 0)
		for k, v := range c.config.Env {
			env = append(env, fmt.Sprintf("%s=%s", k, v))
		}
		c.cmd.Env = env
	}

	var err error
	c.stdin, err = c.cmd.StdinPipe()
	if err != nil {
		return fmt.Errorf("stdin pipe failed: %w", err)
	}

	c.stdout, err = c.cmd.StdoutPipe()
	if err != nil {
		return fmt.Errorf("stdout pipe failed: %w", err)
	}

	if err := c.cmd.Start(); err != nil {
		return fmt.Errorf("start process failed: %w", err)
	}

	c.scanner = bufio.NewScanner(c.stdout)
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

	// 发送 notifications/initialized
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
func (c *StdioMCPClient) Disconnect() {
	if !c.IsConnected() {
		return
	}

	c.setConnected(false)

	if c.stdin != nil {
		c.stdin.Close()
	}
	if c.cmd != nil && c.cmd.Process != nil {
		c.cmd.Process.Kill()
	}

	c.emit("disconnect")
}

// ListTools 列出工具
func (c *StdioMCPClient) ListTools() ([]MCPTool, error) {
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
func (c *StdioMCPClient) CallTool(name string, args map[string]interface{}) (interface{}, error) {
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
func (c *StdioMCPClient) ListResources() ([]MCPResource, error) {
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
func (c *StdioMCPClient) ReadResource(uri string) (*MCPResourceContent, error) {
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
func (c *StdioMCPClient) Call(callCtx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	return c.CallTool(callCtx.ToolName, args)
}

// checkDependency 检测环境依赖
func (c *StdioMCPClient) checkDependency() error {
	if c.envManager == nil {
		return nil
	}

	dependency := c.config.Dependency
	version := c.config.Version

	if dependency == "" {
		return nil
	}

	if dependency == "python" {
		// 检查 Python 环境
		installedVersions, err := c.envManager.ListInstalledPythonVersions()
		if err != nil {
			return err
		}

		isInstalled := false
		for _, v := range installedVersions {
			if v == version {
				isInstalled = true
				break
			}
		}

		if !isInstalled && version != "" {
			if _, err := c.envManager.InstallPython(version); err != nil {
				return err
			}
		}
	} else if dependency == "node" {
		// 检查 Node 环境
		installedVersions, err := c.envManager.ListInstalledNodeVersions()
		if err != nil {
			return err
		}

		isInstalled := false
		for _, v := range installedVersions {
			if v == version {
				isInstalled = true
				break
			}
		}

		if !isInstalled && version != "" {
			if _, err := c.envManager.InstallNode(version); err != nil {
				return err
			}
		}
	}

	return nil
}

// sendAndWait 发送请求并等待响应
func (c *StdioMCPClient) sendAndWait(req MCPMessage) (MCPMessage, error) {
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

	// 发送请求
	body, err := json.Marshal(req)
	if err != nil {
		return MCPMessage{}, err
	}

	c.mu.Lock()
	_, err = c.stdin.Write(append(body, '\n'))
	c.mu.Unlock()
	if err != nil {
		return MCPMessage{}, err
	}

	// 等待响应
	resp := <-ch
	return resp, nil
}

// sendNotification 发送通知
func (c *StdioMCPClient) sendNotification(req MCPMessage) error {
	body, err := json.Marshal(req)
	if err != nil {
		return err
	}

	c.mu.Lock()
	defer c.mu.Unlock()

	_, err = c.stdin.Write(append(body, '\n'))
	return err
}

// readLoop 读取响应循环
func (c *StdioMCPClient) readLoop() {
	for c.IsConnected() {
		if !c.scanner.Scan() {
			break
		}

		line := c.scanner.Text()
		if line == "" {
			continue
		}

		var msg MCPMessage
		if err := json.Unmarshal([]byte(line), &msg); err != nil {
			continue
		}

		// 处理响应
		if msg.ID != nil {
			id, ok := msg.ID.(float64)
			if ok {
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
