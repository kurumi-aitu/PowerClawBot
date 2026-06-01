package interfaces

import "power-claw-bot/common/messages"

// RunAgentType 运行的智能体类型
type RunAgentType string

const (
	// RunAgentTypeAgent 普通智能体
	RunAgentTypeAgent RunAgentType = "agent"
	// RunAgentTypeGroup 群智能体
	RunAgentTypeGroup RunAgentType = "group"
)

// RunAgentInfo 运行智能体信息
type RunAgentInfo struct {
	// 智能体名称
	Name string `json:"name"`
	// 智能体类型
	Type RunAgentType `json:"type"`
}

// MessageRunChannelType 消息运行管道类型
type MessageRunChannelType string

const (
	// MessageRunChannelTypeRunAgentOrGroup 智能体或群智能体
	MessageRunChannelTypeRunAgentOrGroup MessageRunChannelType = "runAgentOrGroup"
	// MessageRunChannelTypePublishIssureBoardMessage 发布问题看板消息
	MessageRunChannelTypePublishIssureBoardMessage MessageRunChannelType = "publishIssureBoardMessage"
	// MessageRunChannelTypeUserAnswerMessage 用户回答消息
	MessageRunChannelTypeUserAnswerMessage MessageRunChannelType = "userAnswerMessage"
)

// MessageFromChannelType 消息来源管道类型
type MessageFromChannelType string

const (
	// MessageFromChannelTypeWeb 网页聊天
	MessageFromChannelTypeWeb MessageFromChannelType = "web"
	// MessageFromChannelTypeDesktop 桌面版本
	MessageFromChannelTypeDesktop MessageFromChannelType = "desktop"
	// MessageFromChannelTypeTasks 任务触发
	MessageFromChannelTypeTasks MessageFromChannelType = "tasks"
	// MessageFromChannelTypeMessageBoard 消息板子
	MessageFromChannelTypeMessageBoard MessageFromChannelType = "messageBoard"
)

// MessageSessionUser 消息会话用户信息
type MessageSessionUser struct {
	// 用户唯一标识符 (UUID)
	Id string `json:"id"`
	// 用户名（唯一）
	Username string `json:"username"`
	// 用户角色
	Role string `json:"role"` // 'admin' | 'user' | 'tenant'
	// 绑定的入口Agent名称（可选）
	Agent string `json:"agent,omitempty"`
}

/**
 * 消息会话接口
 */
type IMessageSession interface {
	// 获取消息会话ID
	GetSessionId() string
	// 获取新消息
	GetNewMessage() string
	// 获取文档列表
	GetDocuments() []messages.DocumentInfo
	// 获取发送者 channelType
	GetFrom() MessageFromChannelType
	// 获取消息运行类型
	GetRunMessageAsType() MessageRunChannelType
	// 获取消息ID
	GetMessageId() string
	// 获取用户信息
	GetUser() MessageSessionUser
	// 获取创建时间
	GetCreateTime() int64
	// 获取运行的智能体名称
	GetRunAgentName(agentManager IAgentManager) string
	// 获取知识库ID列表
	GetKnowledgeIds() []string
}

// MessageSession 消息会话
type MessageSession struct {
	// 消息会话ID
	SessionId string `json:"sessionId"`
	// 新消息
	NewMessage string `json:"newMessage"`
	// 文档列表
	Documents []messages.DocumentInfo `json:"documents"`
	// 发送者 channelType
	From MessageFromChannelType `json:"from"`
	// 消息运行类型
	RunMessageAsType MessageRunChannelType `json:"runMessageAsType,omitempty"`
	// 消息ID
	MessageId string `json:"messageId"`
	// 用户信息
	User MessageSessionUser `json:"user"`
	// 创建时间
	CreateTime int64 `json:"createTime"`
	// 知识库ID列表
	KnowledgeIds []string `json:"knowledgeIds,omitempty"`
}

// GetSessionId 获取消息会话ID
func (m MessageSession) GetSessionId() string {
	return m.SessionId
}

// GetNewMessage 获取新消息
func (m MessageSession) GetNewMessage() string {
	return m.NewMessage
}

// GetDocuments 获取文档列表
func (m MessageSession) GetDocuments() []messages.DocumentInfo {
	return m.Documents
}

// GetFrom 获取发送者 channelType
func (m MessageSession) GetFrom() MessageFromChannelType {
	return m.From
}

// GetRunMessageAsType 获取消息运行类型
func (m MessageSession) GetRunMessageAsType() MessageRunChannelType {
	return m.RunMessageAsType
}

// GetMessageId 获取消息ID
func (m MessageSession) GetMessageId() string {
	return m.MessageId
}

// GetUser 获取用户信息
func (m MessageSession) GetUser() MessageSessionUser {
	return m.User
}

// GetCreateTime 获取创建时间
func (m MessageSession) GetCreateTime() int64 {
	return m.CreateTime
}

// GetKnowledgeIds 获取知识库ID列表
func (m MessageSession) GetKnowledgeIds() []string {
	return m.KnowledgeIds
}

// AgentOrGroupSessionMessage 运行智能体或群智能体的消息会话
type AgentOrGroupSessionMessage struct {
	MessageSession
	// 运行的智能体信息
	RunAgentInfo RunAgentInfo `json:"runAgentInfo"`
}

// GetRunAgentName 获取运行的智能体名称
// 如果是普通智能体，直接返回名称
// 如果是群智能体，返回群组名称（由调用方查找 entryAgent）
func (m AgentOrGroupSessionMessage) GetRunAgentName(agentManager IAgentManager) string {
	return agentManager.GetRunAgentName(m.RunAgentInfo)
}

// IIssueBoardSessionMessage 问题看板消息会话
type IIssueBoardSessionMessage struct {
	MessageSession
	// 运行时间
	RunTime int64 `json:"runTime"`
	// 是否处理完成
	IsHandled bool `json:"isHandled"`
	// 问题看板ID
	IssueBoardId string `json:"issueBoardId"`
}

func (m IIssueBoardSessionMessage) GetRunAgentName(agentManager IAgentManager) string {
	return ""
}

// UserAnswerSessionMessage 用户回答消息会话
type UserAnswerSessionMessage struct {
	MessageSession
	// 用户具体回复的智能体名称
	ToAgent string `json:"toAgent"`
}

func (m UserAnswerSessionMessage) GetRunAgentName(agentManager IAgentManager) string {
	return ""
}

// IssureBoardStack 看板消息的执行堆栈逻辑
type IssureBoardStack struct {
	// 运行智能体信息
	RunAgentInfo RunAgentInfo `json:"runAgentInfo"`
	// 执行堆栈
	Stack []messages.IWorkflowStack `json:"stack"`
}

// GroupInfo 群组信息（用于避免循环依赖）
type GroupInfo struct {
	// 组名称
	Name string `json:"name"`
	// 入口智能体名称
	EntryAgent string `json:"entryAgent"`
}
