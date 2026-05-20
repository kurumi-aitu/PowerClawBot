package messages

// ShellExecResult Shell 命令执行结果
type ShellExecResult struct {
	// 输出
	Stdout string `json:"stdout"`
	// 错误
	Stderr string `json:"stderr"`
	// 是否主动终止
	Killed bool `json:"killed"`
}
