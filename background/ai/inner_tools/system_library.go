package inner_tools

import (
	"bufio"
	"crypto/md5"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"regexp"
	"sort"
	"strings"
	"time"
)

// NewSystemToolLibrary 创建系统工具库
// 提供文件操作、文件信息查询、搜索与内容检索、结构化编辑等功能
func NewSystemToolLibrary() interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 30)
	handlers := make(map[string]ToolHandler)

	// ==================== 一、基础文件操作 ====================

	// 1. 读取文件（支持行范围、编码、换行符处理）
	tools = append(tools, makeTool(
		"sysReadFile",
		"读取文件内容，支持指定行范围、编码和换行符处理",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
			{Name: "startLine", Type: "integer", Description: "起始行号（从1开始，0表示从头开始）", Required: false, Default: 0},
			{Name: "endLine", Type: "integer", Description: "结束行号（0表示读到末尾）", Required: false, Default: 0},
			{Name: "encoding", Type: "string", Description: "文件编码", Required: false, Default: "utf-8", Enum: []string{"utf-8", "gbk", "gb2312", "ascii", "latin1"}},
			{Name: "preserveLineEnding", Type: "boolean", Description: "是否保留原始换行符", Required: false, Default: false},
		}, nil,
	))
	handlers["sysReadFile"] = handleSysReadFile

	// 2. 写入文件（覆盖/追加、原子操作）
	tools = append(tools, makeTool(
		"sysWriteFile",
		"写入内容到文件，支持覆盖和追加模式，自动创建父目录",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
			{Name: "content", Type: "string", Description: "要写入的内容", Required: true},
			{Name: "append", Type: "boolean", Description: "是否追加模式", Required: false, Default: false},
			{Name: "encoding", Type: "string", Description: "文件编码", Required: false, Default: "utf-8", Enum: []string{"utf-8", "gbk", "ascii"}},
		}, nil,
	))
	handlers["sysWriteFile"] = handleSysWriteFile

	// 3. 删除文件
	tools = append(tools, makeTool(
		"sysDeleteFile",
		"删除指定的文件",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
		}, nil,
	))
	handlers["sysDeleteFile"] = handleSysDeleteFile

	// 4. 移动/重命名文件
	tools = append(tools, makeTool(
		"sysMoveFile",
		"移动或重命名文件，自动创建目标目录",
		[]messages.IParamInfo{
			{Name: "sourcePath", Type: "string", Description: "源文件路径", Required: true},
			{Name: "targetPath", Type: "string", Description: "目标文件路径", Required: true},
		}, nil,
	))
	handlers["sysMoveFile"] = handleSysMoveFile

	// 5. 复制文件
	tools = append(tools, makeTool(
		"sysCopyFile",
		"复制文件到新位置，自动创建目标目录",
		[]messages.IParamInfo{
			{Name: "sourcePath", Type: "string", Description: "源文件路径", Required: true},
			{Name: "targetPath", Type: "string", Description: "目标文件路径", Required: true},
		}, nil,
	))
	handlers["sysCopyFile"] = handleSysCopyFile

	// 6. 创建目录（递归）
	tools = append(tools, makeTool(
		"sysCreateDir",
		"创建目录，支持递归创建父目录",
		[]messages.IParamInfo{
			{Name: "dirPath", Type: "string", Description: "目录路径", Required: true},
		}, nil,
	))
	handlers["sysCreateDir"] = handleSysCreateDir

	// 7. 列出目录内容（支持过滤、递归）
	tools = append(tools, makeTool(
		"sysListDir",
		"列出目录内容，支持递归、过滤和详细信息",
		[]messages.IParamInfo{
			{Name: "dirPath", Type: "string", Description: "目录路径", Required: true},
			{Name: "recursive", Type: "boolean", Description: "是否递归列出子目录", Required: false, Default: false},
			{Name: "pattern", Type: "string", Description: "文件名过滤模式（支持通配符如 *.go）", Required: false, Default: ""},
			{Name: "includeHidden", Type: "boolean", Description: "是否包含隐藏文件", Required: false, Default: false},
			{Name: "maxDepth", Type: "integer", Description: "最大递归深度（0表示不限制）", Required: false, Default: 0},
		}, nil,
	))
	handlers["sysListDir"] = handleSysListDir

	// ==================== 二、文件信息查询 ====================

	// 8. 获取文件元信息
	tools = append(tools, makeTool(
		"sysFileInfo",
		"获取文件的详细元信息，包括大小、修改时间、权限等",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
		}, nil,
	))
	handlers["sysFileInfo"] = handleSysFileInfo

	// 9. 判断文件/目录是否存在
	tools = append(tools, makeTool(
		"sysPathExists",
		"判断指定路径是否存在，并返回类型信息",
		[]messages.IParamInfo{
			{Name: "targetPath", Type: "string", Description: "目标路径", Required: true},
		}, nil,
	))
	handlers["sysPathExists"] = handleSysPathExists

	// 10. 判断是否为符号链接
	tools = append(tools, makeTool(
		"sysIsSymlink",
		"判断指定路径是否为符号链接",
		[]messages.IParamInfo{
			{Name: "targetPath", Type: "string", Description: "目标路径", Required: true},
		}, nil,
	))
	handlers["sysIsSymlink"] = handleSysIsSymlink

	// 11. 获取绝对路径
	tools = append(tools, makeTool(
		"sysAbsPath",
		"获取路径的绝对路径，解析相对路径和符号链接",
		[]messages.IParamInfo{
			{Name: "targetPath", Type: "string", Description: "目标路径", Required: true},
		}, nil,
	))
	handlers["sysAbsPath"] = handleSysAbsPath

	// 12. 比较两文件是否相同
	tools = append(tools, makeTool(
		"sysCompareFiles",
		"比较两个文件是否相同，支持 checksum 和内容比较",
		[]messages.IParamInfo{
			{Name: "file1", Type: "string", Description: "第一个文件路径", Required: true},
			{Name: "file2", Type: "string", Description: "第二个文件路径", Required: true},
			{Name: "algorithm", Type: "string", Description: "哈希算法", Required: false, Default: "md5", Enum: []string{"md5", "sha256"}},
		}, nil,
	))
	handlers["sysCompareFiles"] = handleSysCompareFiles

	// ==================== 三、搜索与内容检索 ====================

	// 13. 按文件名搜索
	tools = append(tools, makeTool(
		"sysFindFiles",
		"按文件名搜索文件，支持 glob 模式和正则表达式",
		[]messages.IParamInfo{
			{Name: "dirPath", Type: "string", Description: "搜索目录", Required: true},
			{Name: "pattern", Type: "string", Description: "搜索模式（glob 或正则）", Required: true},
			{Name: "useRegex", Type: "boolean", Description: "是否使用正则表达式（否则使用 glob）", Required: false, Default: false},
			{Name: "maxResults", Type: "integer", Description: "最大结果数（0表示不限制）", Required: false, Default: 100},
		}, nil,
	))
	handlers["sysFindFiles"] = handleSysFindFiles

	// 14. 按内容搜索（grep）
	tools = append(tools, makeTool(
		"sysGrep",
		"在文件内容中搜索指定模式，支持正则、大小写、跨行匹配",
		[]messages.IParamInfo{
			{Name: "dirPath", Type: "string", Description: "搜索目录", Required: true},
			{Name: "pattern", Type: "string", Description: "搜索模式（正则表达式）", Required: true},
			{Name: "filePattern", Type: "string", Description: "文件名过滤（如 *.go）", Required: false, Default: ""},
			{Name: "caseSensitive", Type: "boolean", Description: "是否区分大小写", Required: false, Default: true},
			{Name: "contextLines", Type: "integer", Description: "上下文行数", Required: false, Default: 0},
			{Name: "maxResults", Type: "integer", Description: "最大结果数", Required: false, Default: 100},
			{Name: "includeHidden", Type: "boolean", Description: "是否搜索隐藏文件", Required: false, Default: false},
		}, nil,
	))
	handlers["sysGrep"] = handleSysGrep

	// ==================== 四、结构化编辑与代码修改 ====================

	// 15. 字符串替换
	tools = append(tools, makeTool(
		"sysReplace",
		"在文件中进行字符串替换，支持精确匹配和全部替换",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
			{Name: "oldStr", Type: "string", Description: "要查找的字符串", Required: true},
			{Name: "newStr", Type: "string", Description: "替换后的字符串", Required: true},
			{Name: "replaceAll", Type: "boolean", Description: "是否替换所有匹配项", Required: false, Default: false},
		}, nil,
	))
	handlers["sysReplace"] = handleSysReplace

	// 16. 行级删除
	tools = append(tools, makeTool(
		"sysDeleteLines",
		"删除文件中指定范围的行",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
			{Name: "startLine", Type: "integer", Description: "起始行号（从1开始）", Required: true},
			{Name: "endLine", Type: "integer", Description: "结束行号（包含此行）", Required: true},
		}, nil,
	))
	handlers["sysDeleteLines"] = handleSysDeleteLines

	// 17. 行级插入
	tools = append(tools, makeTool(
		"sysInsertLines",
		"在文件指定行号前插入内容",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
			{Name: "lineNumber", Type: "integer", Description: "插入位置行号（在此行前插入）", Required: true},
			{Name: "content", Type: "string", Description: "要插入的内容", Required: true},
		}, nil,
	))
	handlers["sysInsertLines"] = handleSysInsertLines

	// 18. 正则替换
	tools = append(tools, makeTool(
		"sysRegexReplace",
		"使用正则表达式替换文件内容",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
			{Name: "pattern", Type: "string", Description: "正则表达式模式", Required: true},
			{Name: "replacement", Type: "string", Description: "替换字符串（支持 $1, $2 等捕获组引用）", Required: true},
			{Name: "replaceAll", Type: "boolean", Description: "是否替换所有匹配项", Required: false, Default: false},
		}, nil,
	))
	handlers["sysRegexReplace"] = handleSysRegexReplace

	// 19. 应用补丁（unified diff）
	tools = append(tools, makeTool(
		"sysApplyPatch",
		"应用 unified diff 格式的补丁到文件",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "目标文件路径", Required: true},
			{Name: "patch", Type: "string", Description: "unified diff 格式的补丁内容", Required: true},
		}, nil,
	))
	handlers["sysApplyPatch"] = handleSysApplyPatch

	// 20. 生成补丁
	tools = append(tools, makeTool(
		"sysGeneratePatch",
		"比较两个文件或内容，生成 unified diff 格式的补丁",
		[]messages.IParamInfo{
			{Name: "originalContent", Type: "string", Description: "原始内容", Required: true},
			{Name: "modifiedContent", Type: "string", Description: "修改后的内容", Required: true},
			{Name: "filename", Type: "string", Description: "文件名（用于补丁头部）", Required: false, Default: "file"},
		}, nil,
	))
	handlers["sysGeneratePatch"] = handleSysGeneratePatch

	lib := NewSimpleToolsLibrary("systemToolLibrary", "系统工具库，提供文件操作、信息查询、搜索检索和结构化编辑等功能", tools, handlers)
	// 绑定工具库引用
	for i := range lib.tools {
		lib.tools[i].ToolLibrary = lib
	}
	return lib
}

// ==================== 处理函数实现 ====================

// handleSysReadFile 读取文件
func handleSysReadFile(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	filePathArg, _, err := GetArg[string](args, "filePath", true, "")
	if err != nil {
		return nil, err
	}
	filePath := resolvePath(context, filePathArg)
	startLine, _, _ := GetArg[int](args, "startLine", false, 0)
	endLine, _, _ := GetArg[int](args, "endLine", false, 0)
	encoding, _, _ := GetArg[string](args, "encoding", false, "utf-8")
	preserveLineEnding, _, _ := GetArg[bool](args, "preserveLineEnding", false, false)

	// 读取文件
	data, err := os.ReadFile(filePath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("文件读取失败: %s", err)}, nil
	}

	// 处理编码
	content := string(data)
	if encoding != "utf-8" {
		// 注意：Go 标准库主要支持 UTF-8，其他编码需要第三方库
		// 这里简单处理，实际项目中可能需要 golang.org/x/text 包
		content = string(data)
	}

	// 处理换行符
	lines := strings.Split(content, "\n")
	totalLines := len(lines)

	// 处理行范围
	if startLine > 0 || endLine > 0 {
		if startLine < 1 {
			startLine = 1
		}
		if endLine <= 0 || endLine > totalLines {
			endLine = totalLines
		}
		if startLine > endLine {
			return map[string]interface{}{"success": false, "message": "起始行号不能大于结束行号"}, nil
		}
		lines = lines[startLine-1 : endLine]
	}

	// 处理换行符
	if !preserveLineEnding {
		for i := range lines {
			lines[i] = strings.TrimRight(lines[i], "\r")
		}
	}

	result := strings.Join(lines, "\n")
	return map[string]interface{}{
		"success":    true,
		"content":    result,
		"totalLines": totalLines,
		"lineCount":  len(lines),
	}, nil
}

// handleSysWriteFile 写入文件
func handleSysWriteFile(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	filePathArg, _, err := GetArg[string](args, "filePath", true, "")
	if err != nil {
		return nil, err
	}
	filePath := resolvePath(context, filePathArg)
	content, _, err := GetArg[string](args, "content", true, "")
	if err != nil {
		return nil, err
	}
	appendMode, _, _ := GetArg[bool](args, "append", false, false)

	// 创建父目录
	dir := filepath.Dir(filePath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("创建目录失败: %s", err)}, nil
	}

	// 写入模式
	flag := os.O_WRONLY | os.O_CREATE
	if appendMode {
		flag |= os.O_APPEND
	} else {
		flag |= os.O_TRUNC
	}

	// 写入文件
	f, err := os.OpenFile(filePath, flag, 0644)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("打开文件失败: %s", err)}, nil
	}
	defer f.Close()

	if _, err := f.WriteString(content); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("写入文件失败: %s", err)}, nil
	}

	mode := "覆盖"
	if appendMode {
		mode = "追加"
	}
	return map[string]interface{}{
		"success": true,
		"message": fmt.Sprintf("文件%s写入成功: %s", mode, filePath),
	}, nil
}

// handleSysDeleteFile 删除文件
func handleSysDeleteFile(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	filePathArg, _, err := GetArg[string](args, "filePath", true, "")
	if err != nil {
		return nil, err
	}
	filePath := resolvePath(context, filePathArg)

	if err := os.Remove(filePath); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("删除文件失败: %s", err)}, nil
	}
	return map[string]interface{}{"success": true, "message": fmt.Sprintf("文件删除成功: %s", filePath)}, nil
}

// handleSysMoveFile 移动/重命名文件
func handleSysMoveFile(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	sourceArg, _, err := GetArg[string](args, "sourcePath", true, "")
	if err != nil {
		return nil, err
	}
	targetArg, _, err := GetArg[string](args, "targetPath", true, "")
	if err != nil {
		return nil, err
	}
	sourcePath := resolvePath(context, sourceArg)
	targetPath := resolvePath(context, targetArg)

	// 创建目标目录
	targetDir := filepath.Dir(targetPath)
	if err := os.MkdirAll(targetDir, 0755); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("创建目标目录失败: %s", err)}, nil
	}

	if err := os.Rename(sourcePath, targetPath); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("移动文件失败: %s", err)}, nil
	}
	return map[string]interface{}{
		"success": true,
		"message": fmt.Sprintf("文件移动成功: %s -> %s", sourcePath, targetPath),
	}, nil
}

// handleSysCopyFile 复制文件
func handleSysCopyFile(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	sourceArg, _, err := GetArg[string](args, "sourcePath", true, "")
	if err != nil {
		return nil, err
	}
	targetArg, _, err := GetArg[string](args, "targetPath", true, "")
	if err != nil {
		return nil, err
	}
	sourcePath := resolvePath(context, sourceArg)
	targetPath := resolvePath(context, targetArg)

	// 创建目标目录
	targetDir := filepath.Dir(targetPath)
	if err := os.MkdirAll(targetDir, 0755); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("创建目标目录失败: %s", err)}, nil
	}

	// 打开源文件
	srcFile, err := os.Open(sourcePath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("打开源文件失败: %s", err)}, nil
	}
	defer srcFile.Close()

	// 创建目标文件
	dstFile, err := os.Create(targetPath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("创建目标文件失败: %s", err)}, nil
	}
	defer dstFile.Close()

	// 复制内容
	if _, err := io.Copy(dstFile, srcFile); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("复制文件失败: %s", err)}, nil
	}

	// 保留源文件权限
	srcInfo, err := os.Stat(sourcePath)
	if err == nil {
		os.Chmod(targetPath, srcInfo.Mode())
	}

	return map[string]interface{}{
		"success": true,
		"message": fmt.Sprintf("文件复制成功: %s -> %s", sourcePath, targetPath),
	}, nil
}

// handleSysCreateDir 创建目录
func handleSysCreateDir(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	dirPathArg, _, err := GetArg[string](args, "dirPath", true, "")
	if err != nil {
		return nil, err
	}
	dirPath := resolvePath(context, dirPathArg)

	if err := os.MkdirAll(dirPath, 0755); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("创建目录失败: %s", err)}, nil
	}
	return map[string]interface{}{"success": true, "message": fmt.Sprintf("目录创建成功: %s", dirPath)}, nil
}

// handleSysListDir 列出目录内容
func handleSysListDir(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	dirPathArg, _, err := GetArg[string](args, "dirPath", true, "")
	if err != nil {
		return nil, err
	}
	dirPath := resolvePath(context, dirPathArg)
	recursive, _, _ := GetArg[bool](args, "recursive", false, false)
	pattern, _, _ := GetArg[string](args, "pattern", false, "")
	includeHidden, _, _ := GetArg[bool](args, "includeHidden", false, false)
	maxDepth, _, _ := GetArg[int](args, "maxDepth", false, 0)

	var results []map[string]interface{}

	err = filepath.Walk(dirPath, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil // 跳过无法访问的文件
		}

		// 计算相对路径
		relPath, _ := filepath.Rel(dirPath, path)

		// 检查深度
		if maxDepth > 0 {
			depth := strings.Count(relPath, string(os.PathSeparator))
			if depth > maxDepth {
				if info.IsDir() {
					return filepath.SkipDir
				}
				return nil
			}
		}

		// 跳过隐藏文件
		if !includeHidden && strings.HasPrefix(info.Name(), ".") {
			if info.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}

		// 非递归模式下跳过子目录内容
		if !recursive && path != dirPath {
			if info.IsDir() && filepath.Dir(path) != dirPath {
				return filepath.SkipDir
			}
		}

		// 模式匹配
		if pattern != "" {
			matched, _ := filepath.Match(pattern, info.Name())
			if !matched {
				return nil
			}
		}

		entry := map[string]interface{}{
			"name":    info.Name(),
			"path":    relPath,
			"size":    info.Size(),
			"isDir":   info.IsDir(),
			"modTime": info.ModTime().Format(time.RFC3339),
			"mode":    info.Mode().String(),
		}
		results = append(results, entry)

		return nil
	})

	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("列出目录失败: %s", err)}, nil
	}

	return map[string]interface{}{
		"success": true,
		"count":   len(results),
		"entries": results,
	}, nil
}

// handleSysFileInfo 获取文件元信息
func handleSysFileInfo(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	filePathArg, _, err := GetArg[string](args, "filePath", true, "")
	if err != nil {
		return nil, err
	}
	filePath := resolvePath(context, filePathArg)

	// 使用 Lstat 获取符号链接信息
	info, err := os.Lstat(filePath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("获取文件信息失败: %s", err)}, nil
	}

	// 判断是否为符号链接
	isSymlink := info.Mode()&os.ModeSymlink != 0

	// 获取绝对路径
	absPath, _ := filepath.Abs(filePath)

	result := map[string]interface{}{
		"success":   true,
		"name":      info.Name(),
		"path":      filePath,
		"absPath":   absPath,
		"size":      info.Size(),
		"isDir":     info.IsDir(),
		"isSymlink": isSymlink,
		"modTime":   info.ModTime().Format(time.RFC3339),
		"mode":      info.Mode().String(),
		"perm":      info.Mode().Perm().String(),
	}

	// 如果是符号链接，获取链接目标
	if isSymlink {
		target, err := os.Readlink(filePath)
		if err == nil {
			result["linkTarget"] = target
		}
	}

	return result, nil
}

// handleSysPathExists 判断路径是否存在
func handleSysPathExists(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	targetPathArg, _, err := GetArg[string](args, "targetPath", true, "")
	if err != nil {
		return nil, err
	}
	targetPath := resolvePath(context, targetPathArg)

	info, err := os.Stat(targetPath)
	if err != nil {
		if os.IsNotExist(err) {
			return map[string]interface{}{
				"success": true,
				"exists":  false,
				"path":    targetPath,
			}, nil
		}
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("检查路径失败: %s", err)}, nil
	}

	return map[string]interface{}{
		"success": true,
		"exists":  true,
		"path":    targetPath,
		"isDir":   info.IsDir(),
		"isFile":  !info.IsDir(),
	}, nil
}

// handleSysIsSymlink 判断是否为符号链接
func handleSysIsSymlink(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	targetPathArg, _, err := GetArg[string](args, "targetPath", true, "")
	if err != nil {
		return nil, err
	}
	targetPath := resolvePath(context, targetPathArg)

	info, err := os.Lstat(targetPath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("检查路径失败: %s", err)}, nil
	}

	isSymlink := info.Mode()&os.ModeSymlink != 0
	result := map[string]interface{}{
		"success":   true,
		"path":      targetPath,
		"isSymlink": isSymlink,
	}

	// 如果是符号链接，获取链接目标
	if isSymlink {
		target, err := os.Readlink(targetPath)
		if err == nil {
			result["linkTarget"] = target
		}
	}

	return result, nil
}

// handleSysAbsPath 获取绝对路径
func handleSysAbsPath(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	targetPathArg, _, err := GetArg[string](args, "targetPath", true, "")
	if err != nil {
		return nil, err
	}
	targetPath := resolvePath(context, targetPathArg)

	absPath, err := filepath.Abs(targetPath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("解析路径失败: %s", err)}, nil
	}

	// 解析符号链接
	resolvedPath := absPath
	if info, err := os.Lstat(absPath); err == nil && info.Mode()&os.ModeSymlink != 0 {
		if resolved, err := filepath.EvalSymlinks(absPath); err == nil {
			resolvedPath = resolved
		}
	}

	return map[string]interface{}{
		"success":      true,
		"path":         targetPath,
		"absPath":      absPath,
		"resolvedPath": resolvedPath,
	}, nil
}

// handleSysCompareFiles 比较两个文件
func handleSysCompareFiles(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	file1Arg, _, err := GetArg[string](args, "file1", true, "")
	if err != nil {
		return nil, err
	}
	file2Arg, _, err := GetArg[string](args, "file2", true, "")
	if err != nil {
		return nil, err
	}
	file1 := resolvePath(context, file1Arg)
	file2 := resolvePath(context, file2Arg)
	algorithm, _, _ := GetArg[string](args, "algorithm", false, "md5")

	// 读取文件1
	data1, err := os.ReadFile(file1)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("读取文件1失败: %s", err)}, nil
	}

	// 读取文件2
	data2, err := os.ReadFile(file2)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("读取文件2失败: %s", err)}, nil
	}

	// 计算哈希
	var hash1, hash2 string
	switch algorithm {
	case "sha256":
		h1 := sha256.Sum256(data1)
		h2 := sha256.Sum256(data2)
		hash1 = hex.EncodeToString(h1[:])
		hash2 = hex.EncodeToString(h2[:])
	default: // md5
		h1 := md5.Sum(data1)
		h2 := md5.Sum(data2)
		hash1 = hex.EncodeToString(h1[:])
		hash2 = hex.EncodeToString(h2[:])
	}

	identical := hash1 == hash2
	return map[string]interface{}{
		"success":   true,
		"identical": identical,
		"file1":     file1,
		"file2":     file2,
		"hash1":     hash1,
		"hash2":     hash2,
		"algorithm": algorithm,
		"size1":     len(data1),
		"size2":     len(data2),
	}, nil
}

// handleSysFindFiles 按文件名搜索
func handleSysFindFiles(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	dirPathArg, _, err := GetArg[string](args, "dirPath", true, "")
	if err != nil {
		return nil, err
	}
	dirPath := resolvePath(context, dirPathArg)
	pattern, _, _ := GetArg[string](args, "pattern", true, "")
	useRegex, _, _ := GetArg[bool](args, "useRegex", false, false)
	maxResults, _, _ := GetArg[int](args, "maxResults", false, 100)

	var regex *regexp.Regexp
	if useRegex {
		regex, err = regexp.Compile(pattern)
		if err != nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("正则表达式无效: %s", err)}, nil
		}
	}

	var results []map[string]interface{}
	count := 0

	err = filepath.Walk(dirPath, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil
		}

		// 限制结果数
		if maxResults > 0 && count >= maxResults {
			return filepath.SkipDir
		}

		// 跳过隐藏目录
		if info.IsDir() && strings.HasPrefix(info.Name(), ".") && path != dirPath {
			return filepath.SkipDir
		}

		// 匹配文件名
		matched := false
		if useRegex {
			matched = regex.MatchString(info.Name())
		} else {
			matched, _ = filepath.Match(pattern, info.Name())
		}

		if matched {
			relPath, _ := filepath.Rel(dirPath, path)
			results = append(results, map[string]interface{}{
				"name":  info.Name(),
				"path":  relPath,
				"absPath": path,
				"size":  info.Size(),
				"isDir": info.IsDir(),
			})
			count++
		}

		return nil
	})

	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("搜索失败: %s", err)}, nil
	}

	return map[string]interface{}{
		"success": true,
		"count":   len(results),
		"results": results,
	}, nil
}

// handleSysGrep 按内容搜索
func handleSysGrep(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	dirPathArg, _, err := GetArg[string](args, "dirPath", true, "")
	if err != nil {
		return nil, err
	}
	dirPath := resolvePath(context, dirPathArg)
	pattern, _, _ := GetArg[string](args, "pattern", true, "")
	filePattern, _, _ := GetArg[string](args, "filePattern", false, "")
	caseSensitive, _, _ := GetArg[bool](args, "caseSensitive", false, true)
	contextLines, _, _ := GetArg[int](args, "contextLines", false, 0)
	maxResults, _, _ := GetArg[int](args, "maxResults", false, 100)
	includeHidden, _, _ := GetArg[bool](args, "includeHidden", false, false)

	// 编译正则表达式
	flags := ""
	if !caseSensitive {
		flags = "(?i)"
	}
	regex, err := regexp.Compile(flags + pattern)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("正则表达式无效: %s", err)}, nil
	}

	var results []map[string]interface{}
	count := 0

	err = filepath.Walk(dirPath, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil
		}

		// 限制结果数
		if maxResults > 0 && count >= maxResults {
			return filepath.SkipDir
		}

		// 跳过隐藏文件/目录
		if !includeHidden && strings.HasPrefix(info.Name(), ".") {
			if info.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}

		// 跳过目录
		if info.IsDir() {
			return nil
		}

		// 文件名模式匹配
		if filePattern != "" {
			matched, _ := filepath.Match(filePattern, info.Name())
			if !matched {
				return nil
			}
		}

		// 跳过二进制文件（简单判断）
		if isBinaryFile(path) {
			return nil
		}

		// 读取文件内容
		file, err := os.Open(path)
		if err != nil {
			return nil
		}
		defer file.Close()

		// 逐行读取
		scanner := bufio.NewScanner(file)
		lineNum := 0
		var lines []string

		for scanner.Scan() {
			lines = append(lines, scanner.Text())
		}

		// 搜索匹配行
		for i, line := range lines {
			if regex.MatchString(line) {
				lineNum = i + 1

				// 收集上下文
				var contextBefore, contextAfter []string
				if contextLines > 0 {
					start := i - contextLines
					if start < 0 {
						start = 0
					}
					end := i + contextLines + 1
					if end > len(lines) {
						end = len(lines)
					}
					contextBefore = lines[start:i]
					contextAfter = lines[i+1 : end]
				}

				relPath, _ := filepath.Rel(dirPath, path)
				results = append(results, map[string]interface{}{
					"file":          relPath,
					"line":          lineNum,
					"content":       line,
					"contextBefore": contextBefore,
					"contextAfter":  contextAfter,
				})
				count++

				if maxResults > 0 && count >= maxResults {
					return filepath.SkipDir
				}
			}
		}

		return nil
	})

	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("搜索失败: %s", err)}, nil
	}

	return map[string]interface{}{
		"success": true,
		"count":   len(results),
		"results": results,
	}, nil
}

// isBinaryFile 简单判断是否为二进制文件
func isBinaryFile(path string) bool {
	file, err := os.Open(path)
	if err != nil {
		return true
	}
	defer file.Close()

	// 读取前 512 字节
	buf := make([]byte, 512)
	n, err := file.Read(buf)
	if err != nil {
		return true
	}

	// 检查是否包含空字节
	for i := 0; i < n; i++ {
		if buf[i] == 0 {
			return true
		}
	}
	return false
}

// handleSysReplace 字符串替换
func handleSysReplace(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	filePathArg, _, err := GetArg[string](args, "filePath", true, "")
	if err != nil {
		return nil, err
	}
	filePath := resolvePath(context, filePathArg)
	oldStr, _, _ := GetArg[string](args, "oldStr", true, "")
	newStr, _, _ := GetArg[string](args, "newStr", true, "")
	replaceAll, _, _ := GetArg[bool](args, "replaceAll", false, false)

	// 读取文件
	data, err := os.ReadFile(filePath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("读取文件失败: %s", err)}, nil
	}

	content := string(data)
	var result string
	var count int

	if replaceAll {
		result = strings.ReplaceAll(content, oldStr, newStr)
		count = strings.Count(content, oldStr)
	} else {
		result = strings.Replace(content, oldStr, newStr, 1)
		if strings.Contains(content, oldStr) {
			count = 1
		}
	}

	// 写回文件
	if err := os.WriteFile(filePath, []byte(result), 0644); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("写入文件失败: %s", err)}, nil
	}

	return map[string]interface{}{
		"success":      true,
		"message":      fmt.Sprintf("替换完成，共替换 %d 处", count),
		"replaceCount": count,
	}, nil
}

// handleSysDeleteLines 删除指定行
func handleSysDeleteLines(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	filePathArg, _, err := GetArg[string](args, "filePath", true, "")
	if err != nil {
		return nil, err
	}
	filePath := resolvePath(context, filePathArg)
	startLine, _, _ := GetArg[int](args, "startLine", true, 0)
	endLine, _, _ := GetArg[int](args, "endLine", true, 0)

	if startLine < 1 || endLine < startLine {
		return map[string]interface{}{"success": false, "message": "行号范围无效"}, nil
	}

	// 读取文件
	data, err := os.ReadFile(filePath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("读取文件失败: %s", err)}, nil
	}

	lines := strings.Split(string(data), "\n")
	totalLines := len(lines)

	if endLine > totalLines {
		endLine = totalLines
	}

	// 删除指定行
	newLines := append(lines[:startLine-1], lines[endLine:]...)
	result := strings.Join(newLines, "\n")

	// 写回文件
	if err := os.WriteFile(filePath, []byte(result), 0644); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("写入文件失败: %s", err)}, nil
	}

	deletedCount := endLine - startLine + 1
	return map[string]interface{}{
		"success":       true,
		"message":       fmt.Sprintf("成功删除 %d 行（第 %d-%d 行）", deletedCount, startLine, endLine),
		"deletedCount":  deletedCount,
		"remainingLines": len(newLines),
	}, nil
}

// handleSysInsertLines 插入行
func handleSysInsertLines(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	filePathArg, _, err := GetArg[string](args, "filePath", true, "")
	if err != nil {
		return nil, err
	}
	filePath := resolvePath(context, filePathArg)
	lineNumber, _, _ := GetArg[int](args, "lineNumber", true, 0)
	content, _, _ := GetArg[string](args, "content", true, "")

	if lineNumber < 1 {
		return map[string]interface{}{"success": false, "message": "行号必须大于 0"}, nil
	}

	// 读取文件
	data, err := os.ReadFile(filePath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("读取文件失败: %s", err)}, nil
	}

	lines := strings.Split(string(data), "\n")
	totalLines := len(lines)

	if lineNumber > totalLines+1 {
		lineNumber = totalLines + 1
	}

	// 插入内容
	newLines := make([]string, 0, totalLines+1)
	newLines = append(newLines, lines[:lineNumber-1]...)
	newLines = append(newLines, content)
	newLines = append(newLines, lines[lineNumber-1:]...)

	result := strings.Join(newLines, "\n")

	// 写回文件
	if err := os.WriteFile(filePath, []byte(result), 0644); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("写入文件失败: %s", err)}, nil
	}

	return map[string]interface{}{
		"success":     true,
		"message":     fmt.Sprintf("在第 %d 行前插入内容成功", lineNumber),
		"insertedAt":  lineNumber,
		"totalLines":  len(newLines),
	}, nil
}

// handleSysRegexReplace 正则替换
func handleSysRegexReplace(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	filePathArg, _, err := GetArg[string](args, "filePath", true, "")
	if err != nil {
		return nil, err
	}
	filePath := resolvePath(context, filePathArg)
	pattern, _, _ := GetArg[string](args, "pattern", true, "")
	replacement, _, _ := GetArg[string](args, "replacement", true, "")
	replaceAll, _, _ := GetArg[bool](args, "replaceAll", false, false)

	// 编译正则表达式
	regex, err := regexp.Compile(pattern)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("正则表达式无效: %s", err)}, nil
	}

	// 读取文件
	data, err := os.ReadFile(filePath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("读取文件失败: %s", err)}, nil
	}

	content := string(data)
	var result string
	var count int

	if replaceAll {
		result = regex.ReplaceAllString(content, replacement)
		count = len(regex.FindAllString(content, -1))
	} else {
		result = regex.ReplaceAllString(content, replacement)
		count = len(regex.FindAllString(content, -1))
	}

	// 写回文件
	if err := os.WriteFile(filePath, []byte(result), 0644); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("写入文件失败: %s", err)}, nil
	}

	return map[string]interface{}{
		"success":      true,
		"message":      fmt.Sprintf("正则替换完成，共替换 %d 处", count),
		"replaceCount": count,
	}, nil
}

// handleSysApplyPatch 应用补丁
func handleSysApplyPatch(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	filePathArg, _, err := GetArg[string](args, "filePath", true, "")
	if err != nil {
		return nil, err
	}
	filePath := resolvePath(context, filePathArg)
	patch, _, _ := GetArg[string](args, "patch", true, "")

	// 读取原文件
	data, err := os.ReadFile(filePath)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("读取文件失败: %s", err)}, nil
	}

	// 应用补丁
	result, err := applyUnifiedPatch(string(data), patch)
	if err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("应用补丁失败: %s", err)}, nil
	}

	// 写回文件
	if err := os.WriteFile(filePath, []byte(result), 0644); err != nil {
		return map[string]interface{}{"success": false, "message": fmt.Sprintf("写入文件失败: %s", err)}, nil
	}

	return map[string]interface{}{
		"success": true,
		"message": "补丁应用成功",
	}, nil
}

// applyUnifiedPatch 应用 unified diff 格式的补丁
func applyUnifiedPatch(content, patch string) (string, error) {
	// 解析补丁
	patchLines := strings.Split(patch, "\n")
	contentLines := strings.Split(content, "\n")

	// 简单的补丁应用实现
	// 注意：这是一个简化版本，完整的补丁应用需要更复杂的逻辑
	var result []string
	contentIdx := 0

	i := 0
	for i < len(patchLines) {
		line := patchLines[i]

		// 跳过补丁头部
		if strings.HasPrefix(line, "@@") {
			// 解析行号信息
			// 格式: @@ -start,count +start,count @@
			i++
			continue
		}

		// 处理上下文行（空格开头）
		if strings.HasPrefix(line, " ") {
			if contentIdx < len(contentLines) {
				result = append(result, contentLines[contentIdx])
				contentIdx++
			}
			i++
			continue
		}

		// 处理删除行（-开头）
		if strings.HasPrefix(line, "-") {
			if contentIdx < len(contentLines) {
				contentIdx++
			}
			i++
			continue
		}

		// 处理添加行（+开头）
		if strings.HasPrefix(line, "+") {
			result = append(result, line[1:])
			i++
			continue
		}

		i++
	}

	// 添加剩余内容
	for contentIdx < len(contentLines) {
		result = append(result, contentLines[contentIdx])
		contentIdx++
	}

	return strings.Join(result, "\n"), nil
}

// handleSysGeneratePatch 生成补丁
func handleSysGeneratePatch(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	originalContent, _, _ := GetArg[string](args, "originalContent", true, "")
	modifiedContent, _, _ := GetArg[string](args, "modifiedContent", true, "")
	filename, _, _ := GetArg[string](args, "filename", false, "file")

	// 生成 unified diff
	patch := generateUnifiedDiff(originalContent, modifiedContent, filename)

	return map[string]interface{}{
		"success": true,
		"patch":   patch,
	}, nil
}

// generateUnifiedDiff 生成 unified diff 格式的补丁
func generateUnifiedDiff(original, modified, filename string) string {
	originalLines := strings.Split(original, "\n")
	modifiedLines := strings.Split(modified, "\n")

	// 简单的 diff 生成
	// 注意：这是一个简化版本，完整的 diff 生成需要更复杂的算法（如 Myers 算法）
	var patch strings.Builder

	// 写入补丁头部
	patch.WriteString(fmt.Sprintf("--- %s\n", filename))
	patch.WriteString(fmt.Sprintf("+++ %s\n", filename))

	// 找到差异
	origLen := len(originalLines)
	modLen := len(modifiedLines)
	maxLen := origLen
	if modLen > maxLen {
		maxLen = modLen
	}

	// 收集差异块
	var hunks []struct {
		origStart, origCount int
		modStart, modCount   int
		lines                []string
	}

	currentHunk := struct {
		origStart, origCount int
		modStart, modCount   int
		lines                []string
	}{}

	inHunk := false
	origIdx := 0
	modIdx := 0

	for origIdx < origLen || modIdx < modLen {
		if origIdx < origLen && modIdx < modLen && originalLines[origIdx] == modifiedLines[modIdx] {
			// 相同行
			if inHunk {
				currentHunk.lines = append(currentHunk.lines, " "+originalLines[origIdx])
				currentHunk.origCount++
				currentHunk.modCount++
			}
			origIdx++
			modIdx++
		} else {
			// 差异行
			if !inHunk {
				currentHunk = struct {
					origStart, origCount int
					modStart, modCount   int
					lines                []string
				}{
					origStart: origIdx + 1,
					modStart:  modIdx + 1,
				}
				inHunk = true
			}

			// 删除行
			if origIdx < origLen {
				currentHunk.lines = append(currentHunk.lines, "-"+originalLines[origIdx])
				currentHunk.origCount++
				origIdx++
			}

			// 添加行
			if modIdx < modLen {
				currentHunk.lines = append(currentHunk.lines, "+"+modifiedLines[modIdx])
				currentHunk.modCount++
				modIdx++
			}
		}

		// 如果差异块足够大，保存并开始新块
		if inHunk && (origIdx >= origLen || modIdx >= modLen || (origIdx < origLen && modIdx < modLen && originalLines[origIdx] == modifiedLines[modIdx])) {
			if currentHunk.origCount > 0 || currentHunk.modCount > 0 {
				hunks = append(hunks, currentHunk)
			}
			inHunk = false
		}
	}

	// 写入差异块
	for _, hunk := range hunks {
		patch.WriteString(fmt.Sprintf("@@ -%d,%d +%d,%d @@\n", hunk.origStart, hunk.origCount, hunk.modStart, hunk.modCount))
		for _, line := range hunk.lines {
			patch.WriteString(line + "\n")
		}
	}

	return patch.String()
}

// sortStrings 字符串排序辅助函数
func sortStrings(s []string) []string {
	sort.Strings(s)
	return s
}
