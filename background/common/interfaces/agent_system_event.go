package interfaces

import (
	"power-claw-bot/common/enums"
)

// IAgentSystemEventHooker 智能体系统事件钩子接口
type IAgentSystemEventHooker interface {
	// OnStartRunAgent 注册开始运行智能体事件监听器
	OnStartRunAgent(handler func(userMessage string, toAgent IAgentBuildMessageContext, fromAuthor string) error) func()

	// SendStartRunAgentEvent 发送运行智能体事件
	SendStartRunAgentEvent(userMessage string, toAgent IAgentBuildMessageContext, fromAuthor string) error

	// OnEndRunAgent 注册结束运行智能体事件监听器
	OnEndRunAgent(handler func(assistantMessage string, toAgent IAgentBuildMessageContext, fromAuthor string) error) func()

	// SendEndRunAgentEvent 发送运行智能体事件
	SendEndRunAgentEvent(assistantMessage string, toAgent IAgentBuildMessageContext, fromAuthor string) error

	// OnStartCallFunction 注册开始调用函数事件监听器
	OnStartCallFunction(handler func(agentContext IAgentBuildMessageContext, functionParam map[string]interface{}, functionName string, callId string) (enums.PreCallFunctionStatus, error)) func()

	// SendStartCallFunctionEvent 发送预处理函数调用事件
	SendStartCallFunctionEvent(agentContext IAgentBuildMessageContext, functionParam map[string]interface{}, functionName string, callId string) (enums.PreCallFunctionStatus, error)

	// OnEndCallFunction 注册结束调用函数事件监听器
	OnEndCallFunction(handler func(callResult string, agentContext IAgentBuildMessageContext, functionName string, callId string) error) func()

	// SendEndCallFunctionEvent 发送调用函数事件
	SendEndCallFunctionEvent(callResult string, agentContext IAgentBuildMessageContext, functionName string, callId string) error
}
