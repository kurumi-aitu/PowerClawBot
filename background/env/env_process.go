package env

import (
	"bytes"
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"power-claw-bot/common/interfaces"
)

// EnvProcess Shell 命令执行工具
type EnvProcess struct{}

// RunShell 运行 Shell 命令（支持超时自动终止）
// command: 命令，如 "echo"
// args: 命令参数，如 ["--arg1", "value2"]
// shell: 脚本解释器，如 "powershell", "cmd", "bash", "pwsh"，可选
// pathEnv: 环境变量 PATH 列表
// isAddToPath: 是否将 PATH 添加到环境变量中，默认 true
// cwd: 命令行的当前工作目录，可选
// timeoutMs: 超时时间（毫秒），默认 30000（30秒）
func (p *EnvProcess) RunShell(
	command string,
	args []string,
	shell string,
	pathEnv []string,
	isAddToPath bool,
	cwd string,
	timeoutMs int,
) (*interfaces.ShellExecResult, error) {
	if timeoutMs <= 0 {
		timeoutMs = 30000
	}

	// 确定默认 shell
	shellExecutable := shell
	if shellExecutable == "" {
		if runtime.GOOS == "windows" {
			shellExecutable = "powershell"
		} else {
			shellExecutable = "/bin/bash"
		}
	}

	// 准备环境变量
	env := os.Environ()
	if len(pathEnv) > 0 {
		newPath := buildPATH(pathEnv, isAddToPath)
		env = setEnvVar(env, "PATH", newPath)
	}

	// 构建命令参数
	spawnArgs := buildShellArgs(command, args, shellExecutable)

	// 创建带超时的 context
	ctx, cancel := context.WithTimeout(context.Background(), time.Duration(timeoutMs)*time.Millisecond)
	defer cancel()

	// 创建命令
	var cmd *exec.Cmd
	if runtime.GOOS != "windows" && shellExecutable != "" {
		// Unix 系统使用 shell -c 执行
		fullCmd := command
		if len(args) > 0 {
			fullCmd += " " + strings.Join(args, " ")
		}
		cmd = exec.CommandContext(ctx, shellExecutable, "-c", fullCmd)
	} else {
		cmd = exec.CommandContext(ctx, spawnArgs[0], spawnArgs[1:]...)
	}

	cmd.Env = env
	if cwd != "" {
		cmd.Dir = cwd
	}

	// 捕获输出
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	// 在 Unix 上创建新进程组，以便可以一次性 kill 整个进程树
	if runtime.GOOS != "windows" {
		cmd.SysProcAttr = newSysProcAttr()
	}

	err := cmd.Run()

	result := &interfaces.ShellExecResult{
		Stdout: stdout.String(),
		Stderr: stderr.String(),
		Killed: false,
	}

	if err != nil {
		// 检查是否因超时被终止
		if ctx.Err() == context.DeadlineExceeded {
			result.Killed = true
			return result, nil
		}
		// 检查是否被信号终止
		if exitErr, ok := err.(*exec.ExitError); ok {
			if exitErr.ExitCode() == -1 || exitErr.ExitCode() == 137 {
				result.Killed = true
				return result, nil
			}
		}
		return result, fmt.Errorf("命令执行失败: %s, 错误: %w", stderr.String(), err)
	}

	return result, nil
}

// buildShellArgs 构建 shell 命令参数
func buildShellArgs(command string, args []string, shell string) []string {
	shellLower := strings.ToLower(shell)
	fullArgs := append([]string{command}, args...)

	switch {
	case strings.Contains(shellLower, "powershell") || strings.Contains(shellLower, "pwsh"):
		// PowerShell: 注入 UTF-8 编码设置，解决中文乱码问题
		utf8Prefix := "[Console]::OutputEncoding=[Text.Encoding]::UTF8;"
		utf8Command := utf8Prefix + strings.Join(fullArgs, " ")
		return []string{shell, "-NoProfile", "-NonInteractive", "-Command", utf8Command}
	case strings.Contains(shellLower, "cmd"):
		// CMD: 使用 /c，并切换到 UTF-8 代码页
		chcpPrefix := "chcp 65001 >nul & "
		chcpCommand := chcpPrefix + strings.Join(fullArgs, " ")
		return []string{shell, "/c", chcpCommand}
	default:
		// 其他 shell (bash 等): 使用 -c
		return []string{shell, "-c", strings.Join(fullArgs, " ")}
	}
}

// buildPATH 构建 PATH 环境变量
func buildPATH(pathDirs []string, isAddToPath bool) string {
	separator := string(os.PathListSeparator)
	newPath := strings.Join(pathDirs, separator)
	if isAddToPath {
		newPath += separator + os.Getenv("PATH")
	}
	return newPath
}

// setEnvVar 设置环境变量
func setEnvVar(env []string, key, value string) []string {
	prefix := key + "="
	for i, e := range env {
		if strings.HasPrefix(e, prefix) {
			env[i] = prefix + value
			return env
		}
	}
	return append(env, prefix+value)
}

// GetPathSeparator 获取路径分隔符
func GetPathSeparator() string {
	if runtime.GOOS == "windows" {
		return ";"
	}
	return ":"
}

// JoinPATH 将目录添加到 PATH 前面
func JoinPATH(dir string, currentPATH string) string {
	if currentPATH == "" {
		currentPATH = os.Getenv("PATH")
	}
	return dir + string(os.PathListSeparator) + currentPATH
}

// GetExecutableDir 获取可执行文件所在目录
func GetExecutableDir(execPath string) string {
	return filepath.Dir(execPath)
}
