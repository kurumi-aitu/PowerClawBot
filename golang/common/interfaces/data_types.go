package interfaces

import "power-claw-bot/common/messages"

// IParamInfo 工具参数信息（类型别名，实际定义在 messages 包）
type IParamInfo = messages.IParamInfo

// AgentUseModel 智能体使用模型信息（类型别名，实际定义在 messages 包）
type AgentUseModel = messages.AgentUseModel

// CallUsage 调用使用情况（类型别名，实际定义在 messages 包）
type CallUsage = messages.CallUsage

// NewCallUsage 创建调用使用情况
func NewCallUsage() CallUsage {
	return messages.NewCallUsage()
}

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

// WorkflowContextHistoryHeader 工作流上下文历史记录头（类型别名，实际定义在 messages 包）
type WorkflowContextHistoryHeader = messages.WorkflowContextHistoryHeader
