package interfaces

import (
	"power-claw-bot/common/enums"
	"power-claw-bot/common/messages"
)

// ISessionRuntime 会话运行时接口
type ISessionRuntime interface {
	// GetSessionId 获取会话 ID
	GetSessionId() string

	// GetUsername 获取用户名称
	GetUsername() string

	// GetContext 获取工作流上下文
	GetContext() IUserWorkflowSessionContext

	// GetMessageMiddleware 获取消息通道
	GetMessageMiddleware() IMessageOrientedMiddleware

	// GetState 获取会话状态
	GetState() enums.WorkflowState

	// RunAgent 运行智能体
	RunAgent(stacks *[]messages.IWorkflowStack, stack messages.IWorkflowStack, agentContext IAgentBuildMessageContext) (string, error)

	// RunSession 运行会话服务
	RunSession() error

	// StopSession 终止会话服务
	StopSession() error

	// Run 追加消息到会话
	Run(message IMessageSession) error

	// TerminateAgentOrGroup 终止智能体或智能体组的直接运行
	TerminateAgentOrGroup() error

	// TerminateIssueBoard 终止问题面板的运行
	TerminateIssueBoard(issueBoardId string) error
}
