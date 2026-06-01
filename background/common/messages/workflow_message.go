package messages

import (
	"power-claw-bot/common/enums"
)

// WorkflowStackMessage 工作流堆栈消息基础结构
type WorkflowStackMessage struct {
	// 操作智能体
	Agent string `json:"agent"`
	// 是从哪个执行堆栈延生的
	FromStackIndex int `json:"fromStackIndex"`

	// ----------- 工作流堆栈用户消息 -----------
	// 用户消息内容
	Message string `json:"message"`

	// 如果是被智能体调用更多情况下，需要记住调用智能体使用的哪个工具id来调用的, 当前智能体使用哪个工具进行询问的用户信息
	FunctionCallId string `json:"functionCallId,omitempty"`

	// ----------- 工作流堆栈智能体消息 -----------

	// 被哪个智能体调用的，如果是用户调用则为空
	FromAgent string `json:"fromAgent,omitempty"`

	// ----------- 工作流堆栈询问用户消息 -----------
	// 询问用户的消息内容
	AskMessage string `json:"askMessage"`
	// 提供给用户选择的方案/选项列表
	Items []string `json:"items,omitempty"`

	// ----------- 工作流堆栈用户消息 -----------
	// 知识库ID列表
	KnowledgeIds []string `json:"knowledgeIds,omitempty"`
}

// IWorkflowStack 当前工作流堆栈
type IWorkflowStack struct {
	// 堆栈序号
	Index int `json:"index"`
	// 堆栈动作
	Action enums.WorkflowAction `json:"action"`
	// 动作消息
	Message WorkflowStackMessage `json:"message"` // WorkflowActionRunAgentMessage | WorkflowActionRunAskUserMessage | WorkflowActionRunUserMessage
	// 是否开始运行了当前堆栈动作
	IsStart bool `json:"isStart"`
}

// CreateWorkflowStackMessage 创建工作流堆栈消息
func CreateWorkflowStackMessage(index int, action enums.WorkflowAction, message WorkflowStackMessage) IWorkflowStack {
	return IWorkflowStack{
		Index:   index,
		Action:  action,
		Message: message,
		IsStart: false,
	}
}

// PushToWorkflowStackMessage 添加工作流堆栈消息
func PushToWorkflowStackMessage(stacks *[]IWorkflowStack, action enums.WorkflowAction, message WorkflowStackMessage) {
	*stacks = append(*stacks, CreateWorkflowStackMessage(len(*stacks), action, message))
}
