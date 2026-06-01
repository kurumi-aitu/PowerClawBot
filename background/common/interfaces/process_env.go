package interfaces

import "power-claw-bot/common/messages"

// ShellExecResult Shell 命令执行结果（类型别名，实际定义在 messages 包）
type ShellExecResult = messages.ShellExecResult

// IProcessEnvManager 环境管理接口
type IProcessEnvManager interface {
	// ListInstalledPythonVersions 列出已安装的Python版本
	ListInstalledPythonVersions() ([]string, error)

	// ListInstalledNodeVersions 列出已安装的Node.js版本
	ListInstalledNodeVersions() ([]string, error)

	// InstallNode 安装Node.js版本
	InstallNode(version string) (string, error)

	// InstallPython 安装Python版本
	InstallPython(version string) (string, error)

	// RunShellCommand 运行其他Shell命令
	RunShellCommand(command string, shell string, cwd string, timeoutMs int, pythonVersion string, nodeVersion string) (*ShellExecResult, error)

	// JoinPythonPATH 合并Python环境变量
	JoinPythonPATH(PATH string, version string) (string, error)

	// JoinUvPATH 合并Uv环境变量
	JoinUvPATH(PATH string) (string, error)

	// JoinNodePATH 合并Node.js环境变量
	JoinNodePATH(PATH string, version string) (string, error)
}
