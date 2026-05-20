package interfaces

// IHandleCommandMessage 处理命令消息的接口
type IHandleCommandMessage interface {
	// OnInputCommandMessage 尝试处理命令消息
	OnInputCommandMessage(message string, context IAgentBuildMessageContext) (bool, error)
}
