package messages

import (
	"power-claw-bot/common/enums"
)

// MessageConsumePosition 消息消费位置信息
type MessageConsumePosition struct {
	// 已消费的消息索引位置
	LastConsumedIndex int `json:"lastConsumedIndex"`
	// 最后消费时间戳
	LastConsumeTime int64 `json:"lastConsumeTime"`
}

// ChannelStartEventData 通道启动事件数据
type ChannelStartEventData struct{}

// OnceDoneEventData AI 回答完成事件数据
type OnceDoneEventData struct {
	// 智能体名称
	AgentName string `json:"agentName"`
}

// AssistantMessageEventData 助手消息事件数据
type AssistantMessageEventData struct {
	// 消息内容
	Message string `json:"message"`
	// 智能体名称
	AgentName string `json:"agentName"`
}

// ErrorEventData 错误消息事件数据
type ErrorEventData struct {
	// 错误内容
	Error string `json:"error"`
	// 智能体名称
	AgentName string `json:"agentName"`
}

// DoneEventData 完成消息事件数据
type DoneEventData struct {
	// 会话 ID
	SessionId string `json:"sessionId"`
}

// ToolCallBeforeEventData 工具调用前事件数据
type ToolCallBeforeEventData struct {
	// 智能体名称
	AgentName string `json:"agentName"`
	// 工具名称
	ToolName string `json:"toolName"`
	// 工具参数（已截断）
	Args string `json:"args"`
}

// ToolCallSuccessEventData 工具调用成功事件数据
type ToolCallSuccessEventData struct {
	// 智能体名称
	AgentName string `json:"agentName"`
	// 工具名称
	ToolName string `json:"toolName"`
	// 工具执行结果（已截断）
	Result string `json:"result"`
}

// ToolCallFailedEventData 工具调用失败事件数据
type ToolCallFailedEventData struct {
	// 智能体名称
	AgentName string `json:"agentName"`
	// 工具名称
	ToolName string `json:"toolName"`
	// 错误信息（已截断）
	Error string `json:"error"`
}

// AskAgentMessageEventData 智能体间消息事件数据
type AskAgentMessageEventData struct {
	// 智能体间消息
	Message BaseMessage `json:"message"`
}

// UserAnswerEventData 用户回答事件数据
type UserAnswerEventData struct {
	// 智能体名称
	AgentName string `json:"agentName"`
	// 用户回答内容
	UserAnswer string `json:"userAnswer"`
}

// IssueBoardReplyMessageEventData 问题看板回答事件数据
type IssueBoardReplyMessageEventData struct {
	// 问题看板ID
	IssueBoardId string `json:"issueBoardId"`
	// 消息内容
	Message string `json:"message"`
}

// ChannelMessageEvent 统一的通道消息事件
type ChannelMessageEvent struct {
	// 消息的session id
	SessionId string `json:"sessionId"`
	// 消息事件类型
	Type enums.ChannelMessageType `json:"type"`
	// 消息时间戳
	Timestamp int64 `json:"timestamp"`
	// 事件数据（根据 type 不同而不同）
	Data interface{} `json:"data"`
}

type UpdateAgentTokensEventData struct {
	// 智能体名称
	AgentName string `json:"agentName"`
	// 令牌数
	Tokens int `json:"tokens"`
}

// ThinkingMessageEventData 智能体思考消息事件数据
type ThinkingMessageEventData struct {
	// 思考内容
	Message string `json:"message"`
	// 智能体名称
	AgentName string `json:"agentName"`
}

// ThinkingDoneEventData 智能体思考结束事件数据
type ThinkingDoneEventData struct {
	// 智能体名称
	AgentName string `json:"agentName"`
}
