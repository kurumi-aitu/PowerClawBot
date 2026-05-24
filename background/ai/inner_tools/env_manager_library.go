package inner_tools

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"runtime"
)

// NewEnvManagerToolLibrary 创建环境管理工具库
func NewEnvManagerToolLibrary(envManager interfaces.IProcessEnvManager) interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 3)
	handlers := make(map[string]ToolHandler)

	// 1. 运行 Shell 命令
	platformDesc := "Linux (使用Bash/Shell)"
	shell := "bash"
	shellName := "Shell"
	switch runtime.GOOS {
	case "windows":
		platformDesc = "Windows (使用 PowerShell 语法)"
		shell = "powershell"
		shellName = "PowerShell"
	case "darwin":
		platformDesc = "macOS (使用Bash/Zsh)"
		shell = "bash"
		shellName = "Bash"
	}

	tools = append(tools, makeTool(
		"runBashCommand",
		fmt.Sprintf("在系统默认Shell中运行命令。当前平台: %s，支持标准Shell语法和管道操作, 需要进入某个目录操作需要设置`cwd`参数, pip需要改成 uv pip 安装", platformDesc),
		[]messages.IParamInfo{
			{Name: "command", Type: "string", Description: "要执行的Shell命令", Required: true},
			{Name: "cwd", Type: "string", Description: "设置运行目录", Required: false},
			{Name: "appendPythonVersionToEnv", Type: "string", Description: "在bash环境中添加指定python的环境，默认使用默认python版本", Required: false},
			{Name: "appendNodeVersionToEnv", Type: "string", Description: "在bash环境中添加指定node的环境，默认使用默认node版本", Required: false},
			{Name: "timeoutMs", Type: "number", Description: "超时时间（毫秒），默认15000，超出后强制终止并返回已收集的输出, 超时时间不要设置太久，最好不要超时30秒", Required: false},
		}, nil,
	))
	handlers["runBashCommand"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		command, _, err := GetArg[string](args, "command", true, "")
		if err != nil {
			return nil, err
		}
		cwd, _, _ := GetArg[string](args, "cwd", false, "")
		appendPython, _, _ := GetArg[string](args, "appendPythonVersionToEnv", false, "")
		appendNode, _, _ := GetArg[string](args, "appendNodeVersionToEnv", false, "")
		timeoutMs, exists, _ := GetArg[int](args, "timeoutMs", false, 15000)
		if !exists || timeoutMs == 0 {
			timeoutMs = 15000
		}

		result, err := envManager.RunShellCommand(command, shell, cwd, timeoutMs, appendPython, appendNode)
		if err != nil {
			return nil, err
		}

		message := fmt.Sprintf("%s命令执行成功: %s", shellName, command)
		if result.Killed {
			message = fmt.Sprintf("%s命令执行超时（%dms），已强制终止: %s", shellName, timeoutMs, command)
		}

		return map[string]interface{}{
			"killed":  result.Killed,
			"stdout":  result.Stdout,
			"stderr":  result.Stderr,
			"message": message,
		}, nil
	}

	// 2. 列出已安装的 Python 版本
	tools = append(tools, makeTool(
		"listInstalledPythonVersions",
		"列出所有已安装的Python版本",
		[]messages.IParamInfo{}, nil,
	))
	handlers["listInstalledPythonVersions"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		versions, err := envManager.ListInstalledPythonVersions()
		if err != nil {
			return nil, err
		}
		return map[string]interface{}{
			"success":  true,
			"versions": versions,
			"count":    len(versions),
			"message":  fmt.Sprintf("找到 %d 个已安装的Python版本", len(versions)),
		}, nil
	}

	// 3. 列出已安装的 Node.js 版本
	tools = append(tools, makeTool(
		"listInstalledNodeVersions",
		"列出所有已安装的Node.js版本",
		[]messages.IParamInfo{}, nil,
	))
	handlers["listInstalledNodeVersions"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		versions, err := envManager.ListInstalledNodeVersions()
		if err != nil {
			return nil, err
		}
		return map[string]interface{}{
			"success":  true,
			"versions": versions,
			"count":    len(versions),
			"message":  fmt.Sprintf("找到 %d 个已安装的Node.js版本", len(versions)),
		}, nil
	}

	lib := NewSimpleToolsLibrary("envManagerLibrary", "提供Python、Node.js和Shell命令的环境管理和执行功能，包括版本列表查询、命令执行等", tools, handlers)
	for i := range lib.tools {
		lib.tools[i].ToolLibrary = lib
	}
	return lib
}
