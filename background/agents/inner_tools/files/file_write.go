package files

import (
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/agents/inner_tools"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
)

// NewWriteToolLibrary 创建文件写入工具库
// 提供 write 工具，用于创建或覆盖写入文件
func NewWriteToolLibrary() interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 1)
	handlers := make(map[string]inner_tools.ToolHandler)

	// write 工具：创建或覆盖写入文件
	tools = append(tools, interfaces.ITools{
		Name:     "write",
		Describe: "创建或覆盖写入文件。如果父目录不存在会自动创建。",
		Params: []messages.IParamInfo{
			{Name: "path", Type: "string", Description: "要写入的文件路径", Required: true},
			{Name: "content", Type: "string", Description: "要写入的文件内容", Required: true},
		},
	})
	handlers["write"] = handleWrite

	lib := inner_tools.NewSimpleToolsLibrary(inner_tools.ToolLibraryIdFiles, "writeToolLibrary", "文件写入工具库，提供文件内容写入功能", tools, handlers)
	// 绑定工具库引用
	for i := range lib.GetTools() {
		tools[i].ToolLibrary = lib
	}
	return lib
}

// handleWrite 处理 write 工具调用
// 创建或覆盖写入文件，父目录不存在时自动创建
func handleWrite(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	// 获取参数
	pathArg, _, err := inner_tools.GetArg[string](args, "path", true, "")
	if err != nil {
		return nil, err
	}
	content, _, err := inner_tools.GetArg[string](args, "content", true, "")
	if err != nil {
		return nil, err
	}

	// 路径解析并校验权限：只能写入工作空间目录或白名单路径
	filePath, allowed, reason := inner_tools.ValidateWritePath(context, pathArg)
	if !allowed {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("没有写入权限: %s", reason),
		}, nil
	}

	// 创建父目录
	dir := filepath.Dir(filePath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("创建目录失败: %s", err),
		}, nil
	}

	// 写入文件
	if err := os.WriteFile(filePath, []byte(content), 0644); err != nil {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("文件写入失败: %s", err),
		}, nil
	}

	return map[string]interface{}{
		"success": true,
		"message": fmt.Sprintf("文件写入成功: %s", filePath),
	}, nil
}
