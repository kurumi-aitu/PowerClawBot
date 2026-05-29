package interfaces

import (
	"power-claw-bot/common/messages"
)

// IModel 模型接口
type IModel interface {
	// Chat 发送一条消息
	Chat(context IAgentBuildMessageContext, stack *messages.IWorkflowStack) (messages.BaseMessage, error)

	// Abort 终止当前正在进行的流式回复
	Abort()
}
