package interfaces

// IMessageRunner 消息引擎运行器接口
type IMessageRunner interface {
	// StartSessionService 启动一个常驻的会话服务
	StartSessionService(username string, sessionId string) error

	// StopSessionService 停止一个常驻的会话服务
	StopSessionService(username string, sessionId string) error

	// GetSessionRuntime 获取会话运行时实例
	GetSessionRuntime(username string, sessionId string) (*ISessionRuntime, error)

	// RunSessionMessage 运行一个消息会话
	RunSessionMessage(message IMessageSession) error

	// TerminalRunner 终止一个消息会话
	TerminalRunner(username string, sessionId string, messageType MessageRunChannelType) error
}
