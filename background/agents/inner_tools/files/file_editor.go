package files

import (
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/agents/inner_tools"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"regexp"
	"strings"
)

// NewEditorToolLibrary 创建文件编辑工具库
// 提供 editor 工具，用于精确查找替换文件内容
func NewEditorToolLibrary() interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 1)
	handlers := make(map[string]inner_tools.ToolHandler)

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

	lib := inner_tools.NewSimpleToolsLibrary(inner_tools.ToolLibraryIdFiles, "editorToolLibrary", "文件编辑工具库，提供精确查找替换功能", tools, handlers)
	// 绑定工具库引用
	for i := range lib.GetTools() {
		tools[i].ToolLibrary = lib
	}
	return lib
}

// handleEditor 处理 editor 工具调用
// 规则：
// 1. 如果文件存在，matchStr 必须在文件中唯一匹配才能替换
// 2. 如果文件不存在且 matchStr 为空，则创建新文件，newStr 为文件内容
func handleEditor(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	// 获取参数
	pathArg, _, err := inner_tools.GetArg[string](args, "path", true, "")
	if err != nil {
		return nil, err
	}
	matchStr, _, err := inner_tools.GetArg[string](args, "matchStr", true, "")
	if err != nil {
		return nil, err
	}
	newStr, _, err := inner_tools.GetArg[string](args, "newStr", true, "")
	if err != nil {
		return nil, err
	}
	replaceAll, _, _ := inner_tools.GetArg[bool](args, "replaceAll", false, false)
	useRegex, _, _ := inner_tools.GetArg[bool](args, "useRegex", false, false)

	// 路径解析并校验权限：只能写入工作空间目录或白名单路径
	filePath, allowed, reason := inner_tools.ValidateWritePath(context, pathArg)
	if !allowed {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("没有写入权限: %s", reason),
		}, nil
	}

	// 规范化路径
	filePath = filepath.Clean(filePath)

	// 检查文件是否存在
	_, statErr := os.Stat(filePath)
	fileExists := statErr == nil

	if !fileExists {
		// 文件不存在：matchStr 必须为空才允许创建新文件
		if matchStr != "" {
			return map[string]interface{}{
				"success": false,
				"message": "文件不存在，无法进行替换操作。如果要创建新文件，请将 matchStr 设为空字符串",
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

		// 创建新文件
		if err := os.WriteFile(filePath, []byte(newStr), 0644); err != nil {
			return map[string]interface{}{
				"success": false,
				"message": fmt.Sprintf("文件创建失败: %s", err),
			}, nil
		}

		return map[string]interface{}{
			"success": true,
			"message": fmt.Sprintf("新文件创建成功: %s", filePath),
		}, nil
	}

	// 文件存在：读取文件内容
	data, err := os.ReadFile(filePath)
	if err != nil {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("文件读取失败: %s", err),
		}, nil
	}

	content := string(data)

	// 根据是否使用正则选择替换逻辑
	var newContent string
	var count int

	if useRegex {
		// 正则匹配模式
		regex, err := regexp.Compile(matchStr)
		if err != nil {
			return map[string]interface{}{
				"success": false,
				"message": fmt.Sprintf("正则表达式无效: %s", err),
			}, nil
		}

		matches := regex.FindAllString(content, -1)
		if len(matches) == 0 {
			return map[string]interface{}{
				"success": false,
				"message": "正则表达式未匹配到任何内容，请检查 matchStr 是否正确",
			}, nil
		}
		count = len(matches)

		if replaceAll {
			newContent = regex.ReplaceAllString(content, newStr)
		} else {
			if count > 1 {
				return map[string]interface{}{
					"success": false,
					"message": fmt.Sprintf("正则匹配到 %d 处，必须唯一匹配才能替换。请提供更精确的正则，或设置 replaceAll 为 true 进行全局替换", count),
				}, nil
			}
			newContent = regex.ReplaceAllString(content, newStr)
		}
	} else {
		// 精确字符串匹配模式
		if !strings.Contains(content, matchStr) {
			return map[string]interface{}{
				"success": false,
				"message": "未找到匹配的字符串内容，请检查 matchStr 是否正确",
			}, nil
		}

		count = strings.Count(content, matchStr)

		if replaceAll {
			newContent = strings.ReplaceAll(content, matchStr, newStr)
		} else {
			if count > 1 {
				return map[string]interface{}{
					"success": false,
					"message": fmt.Sprintf("匹配到 %d 处，matchStr 必须唯一匹配才能替换。请提供更精确的查找内容，或设置 replaceAll 为 true 进行全局替换", count),
				}, nil
			}
			newContent = strings.Replace(content, matchStr, newStr, 1)
		}
	}

	// 写回文件
	if err := os.WriteFile(filePath, []byte(newContent), 0644); err != nil {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("文件写入失败: %s", err),
		}, nil
	}

	return map[string]interface{}{
		"success":      true,
		"message":      fmt.Sprintf("文件编辑成功: %s，共替换 %d 处", filePath, count),
		"replaceCount": count,
	}, nil
}
