package files

import (
	"power-claw-bot/agents/inner_tools"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
)

// NewFilesToolLibrary 创建文件操作工具库
// 包含所有文件相关工具：read, write, editor, glob, grep
func NewFilesToolLibrary() interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 5)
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

	// editor 工具：精确查找替换文件内容
	tools = append(tools, interfaces.ITools{
		Name:     "editor",
		Describe: "编辑文件内容，通过匹配查找并替换（支持精确匹配和正则匹配）。默认要求唯一匹配才能替换，可设置 replaceAll 全局替换。如果文件不存在且 matchStr 为空，则创建新文件。",
		Params: []messages.IParamInfo{
			{Name: "path", Type: "string", Description: "要编辑的文件路径", Required: true},
			{Name: "matchStr", Type: "string", Description: "要查找匹配的字符串", Required: true},
			{Name: "newStr", Type: "string", Description: "替换后的新字符串", Required: true},
			{Name: "replaceAll", Type: "boolean", Description: "是否替换所有匹配项，默认 false（仅替换第一个，且要求唯一匹配）", Required: false, Default: false},
			{Name: "useRegex", Type: "boolean", Description: "是否将 matchStr 作为正则表达式匹配，默认 false", Required: false, Default: false},
		},
	})
	handlers["editor"] = handleEditor

	// glob 工具：按文件名搜索文件
	tools = append(tools, interfaces.ITools{
		Name:     "glob",
		Describe: "按文件名搜索文件，支持 glob 模式和正则表达式。只返回文件，不返回目录。",
		Params: []messages.IParamInfo{
			{Name: "dirPath", Type: "string", Description: "搜索目录", Required: true},
			{Name: "pattern", Type: "string", Description: "搜索模式（glob 或正则）", Required: true},
			{Name: "useRegex", Type: "boolean", Description: "是否使用正则表达式（否则使用 glob）", Required: false, Default: false},
			{Name: "maxResults", Type: "integer", Description: "最大结果数（0表示不限制）", Required: false, Default: 100},
		},
	})
	handlers["glob"] = handleGlob

	// grep 工具：在文件内容中搜索指定模式
	tools = append(tools, interfaces.ITools{
		Name:     "grep",
		Describe: "在文件内容中搜索指定模式，支持正则、大小写、上下文行数。",
		Params: []messages.IParamInfo{
			{Name: "dirPath", Type: "string", Description: "搜索目录", Required: true},
			{Name: "pattern", Type: "string", Description: "搜索模式（正则表达式）", Required: true},
			{Name: "filePattern", Type: "string", Description: "文件名过滤（如 *.go）", Required: false, Default: ""},
			{Name: "caseSensitive", Type: "boolean", Description: "是否区分大小写", Required: false, Default: true},
			{Name: "contextLines", Type: "integer", Description: "上下文行数", Required: false, Default: 0},
			{Name: "maxResults", Type: "integer", Description: "最大结果数", Required: false, Default: 100},
			{Name: "includeHidden", Type: "boolean", Description: "是否搜索隐藏文件", Required: false, Default: false},
		},
	})
	handlers["grep"] = handleGrep

	lib := inner_tools.NewSimpleToolsLibrary(inner_tools.ToolLibraryIdFiles, "filesToolLibrary", "文件操作工具库，提供文件读写、编辑、搜索功能", tools, handlers)
	// 绑定工具库引用
	for i := range lib.GetTools() {
		tools[i].ToolLibrary = lib
	}
	return lib
}
