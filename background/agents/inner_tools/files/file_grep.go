package files

import (
	"bufio"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/agents/inner_tools"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"regexp"
)

// grepMatch 单条匹配结果
type grepMatch struct {
	Path          string   `json:"path"`          // 文件路径
	Line          int      `json:"line"`          // 行号
	Text          string   `json:"text"`          // 匹配行内容
	ContextBefore []string `json:"contextBefore"` // 上文内容
	ContextAfter  []string `json:"contextAfter"`  // 下文内容
}

// NewGrepToolLibrary 创建内容搜索工具库
// 提供 grep 工具，用于在文件内容中搜索指定模式
func NewGrepToolLibrary() interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 1)
	handlers := make(map[string]inner_tools.ToolHandler)

	// grep 工具：在文件内容中搜索指定模式，支持正则、大小写、上下文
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

	lib := inner_tools.NewSimpleToolsLibrary(inner_tools.ToolLibraryIdFiles, "grepToolLibrary", "内容搜索工具库，提供文件内容搜索功能", tools, handlers)
	// 绑定工具库引用
	for i := range lib.GetTools() {
		tools[i].ToolLibrary = lib
	}
	return lib
}

// handleGrep 处理 grep 工具调用
// 在文件内容中搜索指定模式，支持正则、大小写、上下文行数
func handleGrep(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	// 获取参数
	dirPathArg, _, err := inner_tools.GetArg[string](args, "dirPath", true, "")
	if err != nil {
		return nil, err
	}
	pattern, _, err := inner_tools.GetArg[string](args, "pattern", true, "")
	if err != nil {
		return nil, err
	}
	filePattern, _, _ := inner_tools.GetArg[string](args, "filePattern", false, "")
	caseSensitive, _, _ := inner_tools.GetArg[bool](args, "caseSensitive", false, true)
	contextLines, _, _ := inner_tools.GetArg[int](args, "contextLines", false, 0)
	maxResults, _, _ := inner_tools.GetArg[int](args, "maxResults", false, 100)
	includeHidden, _, _ := inner_tools.GetArg[bool](args, "includeHidden", false, false)

	// 编译正则表达式
	flags := ""
	if !caseSensitive {
		flags = "(?i)"
	}
	regex, err := regexp.Compile(flags + pattern)
	if err != nil {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("正则表达式无效: %s", err),
		}, nil
	}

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

	var allMatches []grepMatch

	if info.IsDir() {
		// 目录：递归搜索
		allMatches, err = searchDirectoryContent(searchPath, regex, filePattern, contextLines, maxResults, includeHidden)
		if err != nil {
			return map[string]interface{}{
				"success": false,
				"message": fmt.Sprintf("搜索失败: %s", err),
			}, nil
		}
	} else {
		// 单个文件：搜索该文件
		matches, err := searchFileContent(searchPath, regex, contextLines)
		if err != nil {
			return map[string]interface{}{
				"success": false,
				"message": fmt.Sprintf("搜索失败: %s", err),
			}, nil
		}
		allMatches = matches
	}

	return map[string]interface{}{
		"success":   true,
		"matches":   allMatches,
		"total":     len(allMatches),
		"path":      searchPath,
		"truncated": maxResults > 0 && len(allMatches) >= maxResults,
	}, nil
}

// searchDirectoryContent 递归搜索目录中的文件内容
func searchDirectoryContent(dirPath string, regex *regexp.Regexp, filePattern string, contextLines int, maxResults int, includeHidden bool) ([]grepMatch, error) {
	var results []grepMatch

	err := filepath.Walk(dirPath, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil // 跳过无法访问的文件
		}

		// 跳过目录
		if info.IsDir() {
			return nil
		}

		// 跳过隐藏文件（除非明确要求包含）
		if !includeHidden && isHiddenPath(path) {
			return nil
		}

		// 文件名模式过滤
		if filePattern != "" {
			matched, _ := filepath.Match(filePattern, info.Name())
			if !matched {
				return nil
			}
		}

		// 跳过二进制文件
		if isBinaryFile(path) {
			return nil
		}

		// 跳过大文件（超过 1MB）
		if info.Size() > 1024*1024 {
			return nil
		}

		// 搜索文件内容
		matches, err := searchFileContent(path, regex, contextLines)
		if err != nil {
			return nil // 跳过读取失败的文件
		}

		results = append(results, matches...)

		// 达到最大结果数量时停止搜索
		if maxResults > 0 && len(results) >= maxResults {
			return filepath.SkipAll
		}

		return nil
	})

	// 截断到最大数量
	if maxResults > 0 && len(results) > maxResults {
		results = results[:maxResults]
	}

	return results, err
}

// searchFileContent 在单个文件中搜索匹配内容
func searchFileContent(filePath string, regex *regexp.Regexp, contextLines int) ([]grepMatch, error) {
	file, err := os.Open(filePath)
	if err != nil {
		return nil, err
	}
	defer file.Close()

	// 读取所有行
	var lines []string
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		lines = append(lines, scanner.Text())
	}
	if err := scanner.Err(); err != nil {
		// 读取出错时返回已收集的内容
	}

	var matches []grepMatch

	// 搜索匹配行
	for i, line := range lines {
		if regex.MatchString(line) {
			match := grepMatch{
				Path: filePath,
				Line: i + 1, // 行号从 1 开始
				Text: line,
			}

			// 收集上下文
			if contextLines > 0 {
				// 上文
				start := i - contextLines
				if start < 0 {
					start = 0
				}
				match.ContextBefore = lines[start:i]

				// 下文
				end := i + contextLines + 1
				if end > len(lines) {
					end = len(lines)
				}
				match.ContextAfter = lines[i+1 : end]
			}

			matches = append(matches, match)
		}
	}

	return matches, nil
}

// isHiddenPath 判断路径是否为隐藏文件或目录
func isHiddenPath(path string) bool {
	name := filepath.Base(path)
	return len(name) > 0 && name[0] == '.'
}
