package clients

import (
	"encoding/json"
	"fmt"
	"power-claw-bot/common/interfaces"
	"testing"
	"time"
)

// TestAISudaSelectData 测试一体化数据查询 MCP 服务
// 使用预置的 ai-sunda-select-data 配置进行测试
func TestAISudaSelectData(t *testing.T) {
	url := "http://193.112.55.246:8080/mcp"
	env := map[string]string{
		"X-Base-Token": "Bearer eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJpc3N1c2VyIiwiYXVkIjpbImF1ZGllbmNlIl0sInRlbmFudF9pZCI6IjAwMDAwMCIsInJvbGVfbmFtZSI6ImFkbWluaXN0cmF0b3IiLCJ1c2VyX2lkIjoiMTEyMzU5ODgyMTczODY3NTIwMSIsInJvbGVfaWQiOiIxMTIzNTk4ODE2NzM4Njc1MjAxIiwidXNlcl9uYW1lIjoiYWRtaW4iLCJ0b2tlbl90eXBlIjoiYWNjZXNzX3Rva2VuIiwiZGVwdF9pZCI6IjExMjM1OTg4MTM3Mzg2NzUyMDEiLCJhY2NvdW50IjoiYWRtaW4iLCJjbGllbnRfaWQiOiJzYWJlciIsImV4cCI6MTc4MTc5MzY2NSwibmJmIjoxNzgxNzU3NjY1fQ.nlhKIXHUjQT5LNNZHj3p7-T31Gv_tNY-mG9B8Zojavw",
		"Content-Type":  "application/json",
		"Accept":        "application/json, text/event-stream",
	}

	t.Log("[AI-SUDA 测试] 开始测试一体化数据查询 MCP 服务")
	testStreamableHTTP(t, url, env)
}

// TestStreamableHTTP 测试 StreamableHTTP MCP 服务的连接和基本功能
func TestStreamableHTTP(t *testing.T) {
	// 默认测试地址，可通过环境变量覆盖
	url := "http://localhost:8080/mcp"
	testStreamableHTTP(t, url, nil)
}

// testStreamableHTTP 内部测试函数
func testStreamableHTTP(t *testing.T, url string, env map[string]string) {
	t.Helper()

	t.Logf("[测试] 服务地址: %s", url)

	// 1. 创建客户端配置
	config := interfaces.MCPClientConfig{
		Name:          "test-streamable-http",
		TransportType: interfaces.MCPTransportTypeSTREAMABLE_HTTP,
		Url:           url,
		Env:           env,
		Timeout:       30,
	}

	// 2. 创建客户端
	t.Log("[测试] 创建 StreamableHTTP 客户端...")
	client, err := NewStreamableHTTPMCPClient(config)
	if err != nil {
		t.Fatalf("[测试] 创建客户端失败: %v", err)
	}
	defer client.Disconnect()

	// 3. 连接测试
	t.Log("[测试] 连接到 MCP 服务...")
	startTime := time.Now()
	if err := client.Connect(); err != nil {
		t.Fatalf("[测试] 连接失败: %v", err)
	}
	connectDuration := time.Since(startTime)
	t.Logf("[测试] 连接成功! 耗时: %v", connectDuration)

	// 4. 获取连接状态
	t.Logf("[测试] 连接状态: %v", client.IsConnected())

	// 5. 列出工具
	t.Log("[测试] 获取工具列表...")
	tools, err := client.ListTools()
	if err != nil {
		t.Fatalf("[测试] 获取工具列表失败: %v", err)
	}
	t.Logf("[测试] 工具数量: %d", len(tools))
	for i, tool := range tools {
		t.Logf("[测试]   工具 %d: %s - %s", i+1, tool.Name, tool.Description)
	}

	// 6. 列出资源（如果有）
	t.Log("[测试] 获取资源列表...")
	resources, err := client.ListResources()
	if err != nil {
		t.Logf("[测试] 获取资源列表失败（可能不支持）: %v", err)
	} else {
		t.Logf("[测试] 资源数量: %d", len(resources))
		for i, res := range resources {
			t.Logf("[测试]   资源 %d: %s (%s)", i+1, res.Name, res.URI)
		}
	}

	// 7. 测试调用工具（如果有工具可用）
	if len(tools) > 0 {
		testTool := tools[0]
		t.Logf("[测试] 测试调用工具: %s", testTool.Name)

		// 使用空参数调用，主要用于测试连接是否正常
		result, err := client.CallTool(testTool.Name, map[string]interface{}{})
		if err != nil {
			t.Logf("[测试] 调用工具失败（可能是参数问题）: %v", err)
		} else {
			resultJSON, _ := json.MarshalIndent(result, "", "  ")
			t.Logf("[测试] 调用工具成功，结果:\n%s", string(resultJSON))
		}
	}

	t.Log("[测试] StreamableHTTP MCP 服务测试完成!")
}

// TestStreamableHTTPConnection 仅测试连接，不执行工具调用
func TestStreamableHTTPConnection(t *testing.T) {
	url := "http://193.112.55.246:8080/mcp"
	env := map[string]string{
		"X-Base-Token": "Bearer eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJpc3N1c2VyIiwiYXVkIjpbImF1ZGllbmNlIl0sInRlbmFudF9pZCI6IjAwMDAwMCIsInJvbGVfbmFtZSI6ImFkbWluaXN0cmF0b3IiLCJ1c2VyX2lkIjoiMTEyMzU5ODgyMTczODY3NTIwMSIsInJvbGVfaWQiOiIxMTIzNTk4ODE2NzM4Njc1MjAxIiwidXNlcl9uYW1lIjoiYWRtaW4iLCJ0b2tlbl90eXBlIjoiYWNjZXNzX3Rva2VuIiwiZGVwdF9pZCI6IjExMjM1OTg4MTM3Mzg2NzUyMDEiLCJhY2NvdW50IjoiYWRtaW4iLCJjbGllbnRfaWQiOiJzYWJlciIsImV4cCI6MTc4MTc5MzY2NSwibmJmIjoxNzgxNzU3NjY1fQ.nlhKIXHUjQT5LNNZHj3p7-T31Gv_tNY-mG9B8Zojavw",
		"Content-Type":  "application/json",
		"Accept":        "application/json, text/event-stream",
	}

	t.Logf("[连接测试] 开始测试 StreamableHTTP 连接")
	t.Logf("[连接测试] 服务地址: %s", url)

	config := interfaces.MCPClientConfig{
		Name:          "test-connection",
		TransportType: interfaces.MCPTransportTypeSTREAMABLE_HTTP,
		Url:           url,
		Env:           env,
		Timeout:       10,
	}

	client, err := NewStreamableHTTPMCPClient(config)
	if err != nil {
		t.Fatalf("[连接测试] 创建客户端失败: %v", err)
	}
	defer client.Disconnect()

	startTime := time.Now()
	if err := client.Connect(); err != nil {
		t.Fatalf("[连接测试] 连接失败: %v", err)
	}
	duration := time.Since(startTime)

	t.Logf("[连接测试] 连接成功! 耗时: %v", duration)
	t.Logf("[连接测试] 连接状态: %v", client.IsConnected())
}

// TestStreamableHTTPListTools 测试获取工具列表
func TestStreamableHTTPListTools(t *testing.T) {
	url := "http://193.112.55.246:8080/mcp"
	env := map[string]string{
		"X-Base-Token": "Bearer eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJpc3N1c2VyIiwiYXVkIjpbImF1ZGllbmNlIl0sInRlbmFudF9pZCI6IjAwMDAwMCIsInJvbGVfbmFtZSI6ImFkbWluaXN0cmF0b3IiLCJ1c2VyX2lkIjoiMTEyMzU5ODgyMTczODY3NTIwMSIsInJvbGVfaWQiOiIxMTIzNTk4ODE2NzM4Njc1MjAxIiwidXNlcl9uYW1lIjoiYWRtaW4iLCJ0b2tlbl90eXBlIjoiYWNjZXNzX3Rva2VuIiwiZGVwdF9pZCI6IjExMjM1OTg4MTM3Mzg2NzUyMDEiLCJhY2NvdW50IjoiYWRtaW4iLCJjbGllbnRfaWQiOiJzYWJlciIsImV4cCI6MTc4MTc5MzY2NSwibmJmIjoxNzgxNzU3NjY1fQ.nlhKIXHUjQT5LNNZHj3p7-T31Gv_tNY-mG9B8Zojavw",
		"Content-Type":  "application/json",
		"Accept":        "application/json, text/event-stream",
	}

	t.Logf("[工具列表测试] 开始测试获取工具列表")
	t.Logf("[工具列表测试] 服务地址: %s", url)

	config := interfaces.MCPClientConfig{
		Name:          "test-list-tools",
		TransportType: interfaces.MCPTransportTypeSTREAMABLE_HTTP,
		Url:           url,
		Env:           env,
		Timeout:       30,
	}

	client, err := NewStreamableHTTPMCPClient(config)
	if err != nil {
		t.Fatalf("[工具列表测试] 创建客户端失败: %v", err)
	}
	defer client.Disconnect()

	t.Log("[工具列表测试] 连接到 MCP 服务...")
	if err := client.Connect(); err != nil {
		t.Fatalf("[工具列表测试] 连接失败: %v", err)
	}

	t.Log("[工具列表测试] 获取工具列表...")
	tools, err := client.ListTools()
	if err != nil {
		t.Fatalf("[工具列表测试] 获取工具列表失败: %v", err)
	}

	t.Logf("[工具列表测试] 工具数量: %d", len(tools))
	for i, tool := range tools {
		t.Logf("[工具列表测试]   工具 %d:", i+1)
		t.Logf("[工具列表测试]     名称: %s", tool.Name)
		t.Logf("[工具列表测试]     描述: %s", tool.Description)

		// 打印输入参数
		if tool.InputSchema != nil {
			schemaJSON, _ := json.MarshalIndent(tool.InputSchema, "    ", "  ")
			t.Logf("[工具列表测试]     参数:\n    %s", string(schemaJSON))
		}
	}
}

// TestStreamableHTTPCallTool 测试调用指定工具
func TestStreamableHTTPCallTool(t *testing.T) {
	url := "http://193.112.55.246:8080/mcp"
	env := map[string]string{
		"X-Base-Token": "Bearer eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJpc3N1c2VyIiwiYXVkIjpbImF1ZGllbmNlIl0sInRlbmFudF9pZCI6IjAwMDAwMCIsInJvbGVfbmFtZSI6ImFkbWluaXN0cmF0b3IiLCJ1c2VyX2lkIjoiMTEyMzU5ODgyMTczODY3NTIwMSIsInJvbGVfaWQiOiIxMTIzNTk4ODE2NzM4Njc1MjAxIiwidXNlcl9uYW1lIjoiYWRtaW4iLCJ0b2tlbl90eXBlIjoiYWNjZXNzX3Rva2VuIiwiZGVwdF9pZCI6IjExMjM1OTg4MTM3Mzg2NzUyMDEiLCJhY2NvdW50IjoiYWRtaW4iLCJjbGllbnRfaWQiOiJzYWJlciIsImV4cCI6MTc4MTc5MzY2NSwibmJmIjoxNzgxNzU3NjY1fQ.nlhKIXHUjQT5LNNZHj3p7-T31Gv_tNY-mG9B8Zojavw",
		"Content-Type":  "application/json",
		"Accept":        "application/json, text/event-stream",
	}

	// 测试调用的工具名和参数，可根据实际情况修改
	toolName := "query"                                          // 替换为实际工具名
	args := map[string]interface{}{"sql": "SELECT 1 as test"}    // 替换为实际参数

	t.Logf("[工具调用测试] 开始测试")
	t.Logf("[工具调用测试] 服务地址: %s", url)
	t.Logf("[工具调用测试] 工具名称: %s", toolName)

	config := interfaces.MCPClientConfig{
		Name:          "test-tool-call",
		TransportType: interfaces.MCPTransportTypeSTREAMABLE_HTTP,
		Url:           url,
		Env:           env,
		Timeout:       60,
	}

	client, err := NewStreamableHTTPMCPClient(config)
	if err != nil {
		t.Fatalf("[工具调用测试] 创建客户端失败: %v", err)
	}
	defer client.Disconnect()

	t.Log("[工具调用测试] 连接到 MCP 服务...")
	if connectErr := client.Connect(); connectErr != nil {
		t.Fatalf("[工具调用测试] 连接失败: %v", connectErr)
	}

	t.Logf("[工具调用测试] 调用工具 %s...", toolName)
	startTime := time.Now()
	result, err := client.CallTool(toolName, args)
	duration := time.Since(startTime)

	if err != nil {
		t.Fatalf("[工具调用测试] 调用工具失败: %v", err)
	}

	resultJSON, _ := json.MarshalIndent(result, "", "  ")
	t.Logf("[工具调用测试] 调用成功! 耗时: %v", duration)
	t.Logf("[工具调用测试] 结果:\n%s", string(resultJSON))
}

// formatJSON 格式化 JSON 输出的辅助函数
func formatJSON(v interface{}) string {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return fmt.Sprintf("JSON 格式化失败: %v", err)
	}
	return string(data)
}
