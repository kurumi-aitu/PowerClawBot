package messages

import (
	"power-claw-bot/common/config"
	"power-claw-bot/common/enums"
	"time"

	"github.com/google/uuid"
)

type ToolResultMessage struct {
	// 工具调用结果内容
	Content string `json:"content"`
	// 是否成功
	Success bool `json:"success"`
	// 工具调用ID
	CallId string `json:"callId"`
}

// BaseMessage 基础消息结构
type BaseMessage struct {
	// 消息ID
	Id string `json:"id"`
	// 消息角色
	Role enums.MessageRole `json:"role"`
	// 消息内容
	Content string `json:"content"`
	// 推理的消息内容
	ReasonContent string `json:"reasonContent"`
	// 消息时间戳
	Timestamp int64 `json:"timestamp"`

	// ----------------- 助手消息字段 -----------------
	// 助手消息函数调用列表
	ToolCalls []CallFunction `json:"toolCalls,omitempty"`
	// Token 使用统计
	Usage config.TokensUsage `json:"usage,omitempty"`
	// 使用的模型ID
	UseModelId string `json:"useModelId,omitempty"`

	// 工具调用结果列表
	ToolResults []ToolResultMessage `json:"toolResults,omitempty"`
	// ----------------- 助手消息字段 -----------------

	// ----------------- 用户消息字段 -----------------
	// 智能体名称
	Agent string `json:"agent"`
	// 文档列表
	Documents []DocumentInfo `json:"documents,omitempty"`
	// ----------------- 用户消息字段 -----------------

	// ----------------- 智能体间询问消息字段 -----------------
	// 来源智能体名称
	FromAgent string `json:"fromAgent"`
	// 目标智能体名称
	ToAgent string `json:"toAgent"`
	// ----------------- 智能体间询问消息字段 -----------------

	// 询问列表
	Items []string `json:"items,omitempty"`
}

func newBaseMessage(role enums.MessageRole, content string, reasonContent string) BaseMessage {
	return BaseMessage{
		Id:            uuid.New().String(),
		Role:          role,
		Content:       content,
		ReasonContent: reasonContent,
		Timestamp:     time.Now().UnixMilli(),
		Usage:         config.TokensUsage{},
	}
}

// CallFunction 函数调用信息
type CallFunction struct {
	// 函数ID
	Id string `json:"id"`
	// 函数名称
	Name string `json:"name"`
	// 函数参数
	Arguments string `json:"arguments"`
}

// NewAssistantMessage 创建助手消息
func NewAssistantMessage(content string, reasonContent string) BaseMessage {
	return newBaseMessage(enums.MessageRoleAssistant, content, reasonContent)
}

// DocumentInfo 文件附件信息
type DocumentInfo struct {
	// 文件名称
	FileName string `json:"fileName"`
	// 本地路径
	LocalPath string `json:"localPath"`
	// 网络请求地址
	Url string `json:"url"`
}

// NewUserMessage 创建用户消息
func NewUserMessage(content string, agent string, documents []DocumentInfo) BaseMessage {
	userMessage := newBaseMessage(enums.MessageRoleUser, content, "")
	userMessage.Agent = agent
	userMessage.Documents = documents
	return userMessage
}

// NewAskAgentMessage 创建智能体间询问消息
func NewAskAgentMessage(content string, fromAgent string, toAgent string) BaseMessage {
	askAgentMessage := newBaseMessage(enums.MessageRoleAskAgent, content, "")
	askAgentMessage.FromAgent = fromAgent
	askAgentMessage.ToAgent = toAgent
	return askAgentMessage
}

// NewAskUserMessage 创建询问用户消息
func NewAskUserMessage(content string, agent string, items []string) BaseMessage {
	askUserMessage := newBaseMessage(enums.MessageRoleAskUser, content, "")
	askUserMessage.Agent = agent
	askUserMessage.Items = items
	return askUserMessage
}

// NewUserAnswer 创建用户回答消息
func NewUserAnswer(content string) BaseMessage {
	userAnswerMessage := newBaseMessage(enums.MessageRoleUserAnswer, content, "")
	return userAnswerMessage
}

// NewCommandMessage 创建命令消息
func NewCommandMessage(content string) BaseMessage {
	commandMessage := newBaseMessage(enums.MessageRoleCommand, content, "")
	return commandMessage
}

// NewErrorMessage 创建错误消息
func NewErrorMessage(content string) BaseMessage {
	errorMessage := newBaseMessage(enums.MessageRoleError, content, "")
	return errorMessage
}

// NewOptionMessage 创建操作消息
func NewOptionMessage(content string) BaseMessage {
	optionMessage := newBaseMessage(enums.MessageRoleOption, content, "")
	return optionMessage
}

// FindToolResultByTooCall 根据函数调用ID查找工具调用结果
func (assistant *BaseMessage) FindToolResultByTooCall(toolCall CallFunction) *ToolResultMessage {
	if assistant.Role != enums.MessageRoleAssistant || len(assistant.ToolResults) == 0 || assistant.ToolResults == nil {
		return nil
	}
	for _, result := range assistant.ToolResults {
		if result.CallId == toolCall.Id {
			return &result
		}
	}
	return nil
}
