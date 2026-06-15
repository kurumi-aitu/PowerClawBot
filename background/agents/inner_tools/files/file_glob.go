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

// NewGlobToolLibrary 创建文件查找工具库
// 提供 glob 工具，用于按文件名搜索文件
func NewGlobToolLibrary() interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 1)
	handlers := make(map[string]inner_tools.ToolHandler)

	// glob 工具：按文件名搜索文件，支持 glob 模式和正则表达式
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

	lib := inner_tools.NewSimpleToolsLibrary(inner_tools.ToolLibraryIdFiles, "globToolLibrary", "文件查找工具库，提供按文件名搜索功能", tools, handlers)
	// 绑定工具库引用
	for i := range lib.GetTools() {
		tools[i].ToolLibrary = lib
	}
	return lib
}

// handleGlob 处理 glob 工具调用
// 按文件名搜索文件，支持 glob 模式和正则表达式，只返回文件路径，不返回目录
func handleGlob(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	// 获取参数
	dirPathArg, _, err := inner_tools.GetArg[string](args, "dirPath", true, "")
	if err != nil {
		return nil, err
	}
	pattern, _, err := inner_tools.GetArg[string](args, "pattern", true, "")
	if err != nil {
		return nil, err
	}
	useRegex, _, _ := inner_tools.GetArg[bool](args, "useRegex", false, false)
	maxResults, _, _ := inner_tools.GetArg[int](args, "maxResults", false, 100)

	// 解析搜索目录路径
	searchPath := inner_tools.ResolvePath(context, dirPathArg)
	searchPath = filepath.Clean(searchPath)

	// 检查路径是否存在
	info, err := os.Stat(searchPath)
	if err != nil {
		if os.IsNotExist(err) {
			return map[string]interface{}{
				"success": false,
				"message": fmt.Sprintf("目录不存在: %s", searchPath),
			}, nil
		}
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("访问目录失败: %s", err),
		}, nil
	}

	if !info.IsDir() {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("路径不是目录: %s", searchPath),
		}, nil
	}

	// 根据 useRegex 选择匹配方式
	var matchFunc func(name string, relPath string) bool
	if useRegex {
		regex, err := regexp.Compile(pattern)
		if err != nil {
			return map[string]interface{}{
				"success": false,
				"message": fmt.Sprintf("正则表达式无效: %s", err),
			}, nil
		}
		matchFunc = func(name string, relPath string) bool {
			return regex.MatchString(name)
		}
	} else {
		// glob 模式：转换为正则表达式以支持 ** 递归匹配
		regex, err := globToRegex(pattern)
		if err != nil {
			return map[string]interface{}{
				"success": false,
				"message": fmt.Sprintf("glob 模式无效: %s", err),
			}, nil
		}
		matchFunc = func(name string, relPath string) bool {
			return regex.MatchString(relPath)
		}
	}

	// 搜索匹配的文件
	var matches []string
	truncated := false

	err = filepath.Walk(searchPath, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil // 跳过无法访问的文件
		}

		// 只返回文件，不返回目录
		if info.IsDir() {
			return nil
		}

		// 跳过隐藏文件
		if isHiddenPath(path) {
			return nil
		}

		// 获取相对路径用于匹配
		relPath, _ := filepath.Rel(searchPath, path)
		relPath = filepath.ToSlash(relPath)

		// 匹配文件名或相对路径
		matched := false
		if useRegex {
			matched = matchFunc(info.Name(), relPath)
		} else {
			matched = matchFunc(info.Name(), relPath)
		}

		if matched {
			matches = append(matches, path)
		}

		// 达到最大结果数量时停止搜索
		if maxResults > 0 && len(matches) >= maxResults {
			truncated = true
			return filepath.SkipAll
		}

		return nil
	})

	if err != nil {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("搜索失败: %s", err),
		}, nil
	}

	return map[string]interface{}{
		"success":   true,
		"files":     matches,
		"total":     len(matches),
		"path":      searchPath,
		"truncated": truncated,
	}, nil
}

// globToRegex 将 glob 模式转换为正则表达式
// 支持：** 递归匹配子目录，* 匹配文件名，? 匹配单个字符
func globToRegex(pattern string) (*regexp.Regexp, error) {
	// 统一使用正斜杠
	pattern = filepath.ToSlash(pattern)

	var regex strings.Builder
	regex.WriteString("^")

	i := 0
	for i < len(pattern) {
		ch := pattern[i]

		if ch == '*' && i+1 < len(pattern) && pattern[i+1] == '*' {
			// ** 递归匹配子目录
			regex.WriteString("(.+/)?")
			// 跳过 **
			i += 2
			// 如果后面跟着 /，也跳过
			if i < len(pattern) && pattern[i] == '/' {
				i++
			}
		} else if ch == '*' {
			// * 匹配文件名（不包括路径分隔符）
			regex.WriteString("[^/]*")
			i++
		} else if ch == '?' {
			// ? 匹配单个字符（不包括路径分隔符）
			regex.WriteString("[^/]")
			i++
		} else if ch == '.' || ch == '(' || ch == ')' || ch == '+' || ch == '^' || ch == '$' || ch == '{' || ch == '}' || ch == '[' || ch == ']' || ch == '|' || ch == '\\' {
			// 转义正则特殊字符
			regex.WriteString("\\")
			regex.WriteByte(ch)
			i++
		} else {
			regex.WriteByte(ch)
			i++
		}
	}

	regex.WriteString("$")

	return regexp.Compile(regex.String())
}
