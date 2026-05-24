package interfaces

import "power-claw-bot/common/messages"


// ToolCallContext 工具调用上下文（保留在此包，因为引用了 IAgentBuildMessageContext 接口）
type ToolCallContext struct {
	// 工具名称
	ToolName string `json:"toolName"`
	// 工具调用ID
	ToolCallId string `json:"toolCallId"`
	// 调用工具的执行上下文
	Context IAgentBuildMessageContext `json:"context"`
	// 执行堆栈（指针类型，使工具内部修改能传播回调用方）
	Stacks *[]messages.IWorkflowStack `json:"stacks"`
}


