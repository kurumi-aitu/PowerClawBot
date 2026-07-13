package enums

// MessageRole 消息角色
type MessageRole string

const (
	// MessageRoleSystem 系统消息
	MessageRoleSystem MessageRole = "system"
	// MessageRoleUser 用户消息
	MessageRoleUser MessageRole = "user"
	// MessageRoleAssistant 助手消息
	MessageRoleAssistant MessageRole = "assistant"
	// MessageRoleCommand 命令消息
	MessageRoleCommand MessageRole = "command"
	// MessageRoleError 错误消息
	MessageRoleError MessageRole = "error"
	// MessageRoleOption 操作消息
	MessageRoleOption MessageRole = "option"
	// MessageRoleAskUser AI 询问用户的消息
	MessageRoleAskUser MessageRole = "AskUser"
	// MessageRoleUserAnswer 用户回答的消息
	MessageRoleUserAnswer MessageRole = "UserAnswer"
	// MessageRoleAskAgent 智能体询问智能体的消息
	MessageRoleAskAgent MessageRole = "AskAgent"
)

// PreCallFunctionStatus 预处理函数调用状态
type PreCallFunctionStatus int

const (
	// PreCallFunctionStatusAllow 允许调用
	PreCallFunctionStatusAllow PreCallFunctionStatus = 0
	// PreCallFunctionStatusDeny 拒绝调用
	PreCallFunctionStatusDeny PreCallFunctionStatus = 1
)

// WorkflowState 工作流状态
type WorkflowState int

const (
	// WorkflowStateRunning 运行中，正在处理用户消息
	WorkflowStateRunning WorkflowState = 0
	// WorkflowStateTerminated 本次完整对话结束
	WorkflowStateTerminated WorkflowState = 1
	// WorkflowStateFinished 已完成，无法继续处理
	WorkflowStateFinished WorkflowState = 3
)

// ChannelMessageType 消息通道事件类型
type ChannelMessageType string

const (
	// ChannelMessageTypeChannelStart 通道启动
	ChannelMessageTypeChannelStart ChannelMessageType = "channel_start"
	// ChannelMessageTypeOnceDone AI 回答完成
	ChannelMessageTypeOnceDone ChannelMessageType = "once_done"
	// ChannelMessageTypeUserMessage 用户消息
	ChannelMessageTypeUserMessage ChannelMessageType = "user_message"
	// ChannelMessageTypeAssistantMessage 助手消息
	ChannelMessageTypeAssistantMessage ChannelMessageType = "assistant_message"
	// ChannelMessageTypeError 错误消息
	ChannelMessageTypeError ChannelMessageType = "error"
	// ChannelMessageTypeDone 完成消息
	ChannelMessageTypeDone ChannelMessageType = "done"
	// ChannelMessageTypeToolCallBefore 工具调用前事件
	ChannelMessageTypeToolCallBefore ChannelMessageType = "tool_call_before"
	// ChannelMessageTypeToolCallSuccess 工具调用成功事件
	ChannelMessageTypeToolCallSuccess ChannelMessageType = "tool_call_success"
	// ChannelMessageTypeToolCallFailed 工具调用失败事件
	ChannelMessageTypeToolCallFailed ChannelMessageType = "tool_call_failed"
	// ChannelMessageTypeAskAgentMessage 智能体给智能体发送信息的消息
	ChannelMessageTypeAskAgentMessage ChannelMessageType = "ask_agent_message"
	// ChannelMessageTypeAskUserMessage 智能体询问用户的消息
	ChannelMessageTypeAskUserMessage ChannelMessageType = "ask_user_message"
	// ChannelMessageTypeUserAnswer 用户回答智能体的消息
	ChannelMessageTypeUserAnswer ChannelMessageType = "user_answer"
	// ChannelMessageTypeIssueBoardReplyMessage 问题看板回答消息
	ChannelMessageTypeIssueBoardReplyMessage ChannelMessageType = "issue_board_reply_message"
	// ChannelMessageTypeUpdateAgentTokens 更新智能体令牌数
	ChannelMessageTypeUpdateAgentTokens ChannelMessageType = "update_agent_tokens"
	// ChannelMessageTypeThinkingType 智能体思考消息
	ChannelMessageTypeThinkingType ChannelMessageType = "thinking_message"
	// ChannelMessageTypeThinkingDone 智能体思考结束
	ChannelMessageTypeThinkingDone ChannelMessageType = "thinking_done"
	// ChannelSpecialEvent 特殊事件 (特殊事件，需要无损的传递到前端，包含 事件名称 / 事件数据)
	ChannelSpecialEvent ChannelMessageType = "channel_special_event"
)

// WorkflowAction 工作流堆栈动作类型
type WorkflowAction string

const (
	// WorkflowActionRunUser 执行用户消息的动作
	WorkflowActionRunUser WorkflowAction = "run_user"
	// WorkflowActionRunAgent 运行智能体动作
	WorkflowActionRunAgent WorkflowAction = "run_agent"
	// WorkflowActionRunAskUser 运行询问用户动作
	WorkflowActionRunAskUser WorkflowAction = "run_ask_user"
)
