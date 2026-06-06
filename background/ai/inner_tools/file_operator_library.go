package inner_tools

import (
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
)

// resolvePath 路径处理通用函数
// 如果传入的是相对路径，则拼接工作空间目录返回绝对路径
func resolvePath(context *interfaces.ToolCallContext, inputPath string) string {
	if filepath.IsAbs(inputPath) {
		return inputPath
	}
	workspaceDir := context.Context.GetWorkspaceDir()
	if workspaceDir != "" {
		return filepath.Join(workspaceDir, inputPath)
	}
	return inputPath
}

// NewFileOperatorToolLibrary 创建文件操作工具库
func NewFileOperatorToolLibrary() interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 10)
	handlers := make(map[string]ToolHandler)

	// 1. 创建文件
	tools = append(tools, makeTool(
		"createFile",
		"创建文件，如果存在则覆盖，可以指定初始内容和编码",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
			{Name: "content", Type: "string", Description: "文件初始内容", Required: false, Default: ""},
			{Name: "encoding", Type: "string", Description: "文件编码", Required: false, Default: "utf-8", Enum: []string{"utf-8", "ascii", "base64", "latin1"}},
		}, nil,
	))
	handlers["createFile"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		filePathArg, _, err := GetArg[string](args, "filePath", true, "")
		if err != nil {
			return nil, err
		}
		filePath := resolvePath(context, filePathArg)
		content, _, _ := GetArg[string](args, "content", false, "")
		dir := filepath.Dir(filePath)
		if err := os.MkdirAll(dir, 0755); err != nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("文件创建失败: %s", err)}, nil
		}
		if err := os.WriteFile(filePath, []byte(content), 0644); err != nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("文件创建失败: %s", err)}, nil
		}
		return map[string]interface{}{"success": true, "message": fmt.Sprintf("文件创建成功: %s", filePath)}, nil
	}

	// 2. 创建目录
	tools = append(tools, makeTool(
		"createDirectory",
		"创建目录，支持递归创建父目录",
		[]messages.IParamInfo{
			{Name: "dirPath", Type: "string", Description: "目录路径", Required: true},
		}, nil,
	))
	handlers["createDirectory"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		dirPathArg, _, err := GetArg[string](args, "dirPath", true, "")
		if err != nil {
			return nil, err
		}
		dirPath := resolvePath(context, dirPathArg)
		if err := os.MkdirAll(dirPath, 0755); err != nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("目录创建失败: %s", err)}, nil
		}
		return map[string]interface{}{"success": true, "message": fmt.Sprintf("目录创建成功: %s", dirPath)}, nil
	}

	// 3. 删除文件
	tools = append(tools, makeTool(
		"deleteFile",
		"删除指定的文件",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
		}, nil,
	))
	handlers["deleteFile"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		filePathArg, _, err := GetArg[string](args, "filePath", true, "")
		if err != nil {
			return nil, err
		}
		filePath := resolvePath(context, filePathArg)
		if err := os.Remove(filePath); err != nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("文件删除失败: %s", err)}, nil
		}
		return map[string]interface{}{"success": true, "message": fmt.Sprintf("文件删除成功: %s", filePath)}, nil
	}

	// 4. 删除目录
	tools = append(tools, makeTool(
		"deleteDirectory",
		"删除指定的目录及其所有内容",
		[]messages.IParamInfo{
			{Name: "dirPath", Type: "string", Description: "目录路径", Required: true},
		}, nil,
	))
	handlers["deleteDirectory"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		dirPathArg, _, err := GetArg[string](args, "dirPath", true, "")
		if err != nil {
			return nil, err
		}
		dirPath := resolvePath(context, dirPathArg)
		if err := os.RemoveAll(dirPath); err != nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("目录删除失败: %s", err)}, nil
		}
		return map[string]interface{}{"success": true, "message": fmt.Sprintf("目录删除成功: %s", dirPath)}, nil
	}

	// 5. 判断路径是否存在
	tools = append(tools, makeTool(
		"pathExists",
		"判断指定的文件或目录路径是否存在",
		[]messages.IParamInfo{
			{Name: "targetPath", Type: "string", Description: "目标路径", Required: true},
		}, nil,
	))
	handlers["pathExists"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		targetPathArg, _, err := GetArg[string](args, "targetPath", true, "")
		if err != nil {
			return nil, err
		}
		targetPath := resolvePath(context, targetPathArg)
		_, statErr := os.Stat(targetPath)
		exists := statErr == nil
		return map[string]interface{}{"exists": exists, "path": targetPath}, nil
	}

	// 6. 写入内容到文件
	tools = append(tools, makeTool(
		"writeFile",
		"写入内容到文件，可以指定编码",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
			{Name: "content", Type: "string", Description: "要写入的内容", Required: true},
			{Name: "encoding", Type: "string", Description: "文件编码", Required: false, Default: "utf-8", Enum: []string{"utf-8", "ascii", "base64", "latin1"}},
		}, nil,
	))
	handlers["writeFile"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		filePathArg, _, err := GetArg[string](args, "filePath", true, "")
		if err != nil {
			return nil, err
		}
		filePath := resolvePath(context, filePathArg)
		content, _, err := GetArg[string](args, "content", true, "")
		if err != nil {
			return nil, err
		}
		if err := os.WriteFile(filePath, []byte(content), 0644); err != nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("文件写入失败: %s", err)}, nil
		}
		return map[string]interface{}{"success": true, "message": fmt.Sprintf("文件写入成功: %s", filePath)}, nil
	}

	// 7. 移动文件
	tools = append(tools, makeTool(
		"moveFile",
		"将文件从路径A移动到路径B",
		[]messages.IParamInfo{
			{Name: "sourcePath", Type: "string", Description: "源文件路径", Required: true},
			{Name: "targetPath", Type: "string", Description: "目标文件路径", Required: true},
		}, nil,
	))
	handlers["moveFile"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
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
		targetDir := filepath.Dir(targetPath)
		os.MkdirAll(targetDir, 0755)
		if err := os.Rename(sourcePath, targetPath); err != nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("文件移动失败: %s", err)}, nil
		}
		return map[string]interface{}{"success": true, "message": fmt.Sprintf("文件移动成功: %s -> %s", sourcePath, targetPath)}, nil
	}

	// 8. 复制文件
	tools = append(tools, makeTool(
		"copyFile",
		"将文件从路径A复制到路径B",
		[]messages.IParamInfo{
			{Name: "sourcePath", Type: "string", Description: "源文件路径", Required: true},
			{Name: "targetPath", Type: "string", Description: "目标文件路径", Required: true},
		}, nil,
	))
	handlers["copyFile"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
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
		targetDir := filepath.Dir(targetPath)
		os.MkdirAll(targetDir, 0755)
		data, err := os.ReadFile(sourcePath)
		if err != nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("文件复制失败: %s", err)}, nil
		}
		if err := os.WriteFile(targetPath, data, 0644); err != nil {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("文件复制失败: %s", err)}, nil
		}
		return map[string]interface{}{"success": true, "message": fmt.Sprintf("文件复制成功: %s -> %s", sourcePath, targetPath)}, nil
	}

	// 9. 读取文件
	tools = append(tools, makeTool(
		"readFile",
		"读取文件内容，可以指定编码",
		[]messages.IParamInfo{
			{Name: "filePath", Type: "string", Description: "文件路径", Required: true},
			{Name: "encoding", Type: "string", Description: "文件编码", Required: false, Default: "utf-8", Enum: []string{"utf-8", "ascii", "base64", "latin1"}},
		}, nil,
	))
	handlers["readFile"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		filePathArg, _, err := GetArg[string](args, "filePath", true, "")
		if err != nil {
			return nil, err
		}
		filePath := resolvePath(context, filePathArg)
		data, err := os.ReadFile(filePath)
		if err != nil {
			return nil, fmt.Errorf("文件读取失败: %s", err)
		}
		return map[string]interface{}{"success": true, "message": fmt.Sprintf("文件读取成功: %s", filePath), "content": string(data)}, nil
	}

	// 10. 列出目录
	tools = append(tools, makeTool(
		"lsDir",
		"列出目录下的所有文件和子目录",
		[]messages.IParamInfo{
			{Name: "dirPath", Type: "string", Description: "目录路径", Required: true},
		}, nil,
	))
	handlers["lsDir"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		dirPathArg, _, err := GetArg[string](args, "dirPath", true, "")
		if err != nil {
			return nil, err
		}
		dirPath := resolvePath(context, dirPathArg)
		entries, err := os.ReadDir(dirPath)
		if err != nil {
			return nil, fmt.Errorf("目录读取失败: %s", err)
		}
		files := make([]string, 0, len(entries))
		for _, entry := range entries {
			files = append(files, entry.Name())
		}
		return map[string]interface{}{"success": true, "message": fmt.Sprintf("目录 %s 下的文件和子目录: %v", dirPath, files), "files": files}, nil
	}

	lib := NewSimpleToolsLibrary("fileOperatorToolLibrary", "提供文件和目录操作的工具集合", tools, handlers)
	// 绑定工具库引用
	for i := range lib.tools {
		lib.tools[i].ToolLibrary = lib
	}
	return lib
}
