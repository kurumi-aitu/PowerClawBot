package files

import (
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/agents/inner_tools"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"strings"
)

// NewReadToolLibrary 创建文件读取工具库
// 提供 read 工具，用于读取文件内容，支持指定行范围
func NewReadToolLibrary() interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 1)
	handlers := make(map[string]inner_tools.ToolHandler)

	// read 工具：读取文件内容，可指定行范围
	tools = append(tools, interfaces.ITools{
		Name:     "read",
		Describe: "读取文件内容，可指定行范围。大文件建议指定行范围分段读取。二进制文件会返回错误。",
		Params: []messages.IParamInfo{
			{Name: "path", Type: "string", Description: "要读取的文件路径", Required: true},
			{Name: "offset", Type: "integer", Description: "起始行号（从 0 开始）", Required: false, Default: 0},
			{Name: "limit", Type: "integer", Description: "读取的行数", Required: false, Default: 2000},
		},
	})
	handlers["read"] = handleRead

	lib := inner_tools.NewSimpleToolsLibrary(inner_tools.ToolLibraryIdFiles, "readToolLibrary", "文件读取工具库，提供文件内容读取功能", tools, handlers)
	// 绑定工具库引用
	for i := range lib.GetTools() {
		tools[i].ToolLibrary = lib
	}
	return lib
}

// handleRead 处理 read 工具调用
// 读取文件内容，支持指定行范围。大文件建议指定行范围分段读取。二进制文件会返回错误。
func handleRead(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	// 获取参数
	pathArg, _, err := inner_tools.GetArg[string](args, "path", true, "")
	if err != nil {
		return nil, err
	}
	offset, _, _ := inner_tools.GetArg[int](args, "offset", false, 0)
	limit, _, _ := inner_tools.GetArg[int](args, "limit", false, 2000)

	// 路径解析：相对路径基于工作空间目录
	filePath := inner_tools.ResolvePath(context, pathArg)

	// 规范化路径
	filePath = filepath.Clean(filePath)

	// 检查文件是否存在
	info, err := os.Stat(filePath)
	if err != nil {
		if os.IsNotExist(err) {
			return map[string]interface{}{
				"success": false,
				"message": fmt.Sprintf("文件不存在: %s", filePath),
			}, nil
		}
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("访问文件失败: %s", err),
		}, nil
	}

	// 检查是否为目录
	if info.IsDir() {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("路径是一个目录，不是文件: %s", filePath),
		}, nil
	}

	// 检查是否为二进制文件
	if isBinaryFile(filePath) {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("二进制文件无法读取内容: %s", filePath),
		}, nil
	}

	// 读取文件内容
	data, err := os.ReadFile(filePath)
	if err != nil {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("文件读取失败: %s", err),
		}, nil
	}

	// 按行分割
	lines := strings.Split(string(data), "\n")
	totalLines := len(lines)

	// 参数修正
	if offset < 0 {
		offset = 0
	}
	if limit < 0 {
		limit = 2000
	}
	if offset >= totalLines {
		return map[string]interface{}{
			"success":    true,
			"content":    "",
			"totalLines": totalLines,
			"offset":     offset,
			"limit":      limit,
			"truncated":  false,
		}, nil
	}

	// 计算结束行
	endLine := offset + limit
	if endLine > totalLines {
		endLine = totalLines
	}

	// 截取指定范围的行
	selectedLines := lines[offset:endLine]
	truncated := endLine < totalLines

	// 格式化输出：每行添加行号（从 1 开始显示）
	var result strings.Builder
	for i, line := range selectedLines {
		lineNum := offset + i + 1 // 行号从 1 开始
		result.WriteString(fmt.Sprintf("%6d\t%s\n", lineNum, line))
	}

	return map[string]interface{}{
		"success":    true,
		"content":    result.String(),
		"totalLines": totalLines,
		"offset":     offset,
		"limit":      limit,
		"truncated":  truncated,
	}, nil
}

// isBinaryFile 检查文件是否为二进制文件
// 通过读取前 512 字节检查是否包含空字节
func isBinaryFile(path string) bool {
	file, err := os.Open(path)
	if err != nil {
		return true
	}
	defer file.Close()

	buf := make([]byte, 512)
	n, err := file.Read(buf)
	if err != nil {
		return true
	}

	for i := 0; i < n; i++ {
		if buf[i] == 0 {
			return true
		}
	}
	return false
}
