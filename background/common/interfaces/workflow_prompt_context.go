package interfaces

import (
	"power-claw-bot/common/config"
	"power-claw-bot/common/messages"
)

// AskUserData 询问用户结构（类型别名，实际定义在 messages 包）
type AskUserData = messages.AskUserData

// IAgentBuildMessageContext 智能体构建消息上下文接口
type IAgentBuildMessageContext interface {
	// GetAgent 获取智能体
	GetAgent() *messages.Agent

	// SetAgent 设置智能体
	SetAgent(agent *messages.Agent)

	// GetMessages 获取消息
	GetMessages() []messages.BaseMessage

	// UpdateMessage 更新消息列表
	UpdateMessage(messages []messages.BaseMessage)

	// CheckAssistantCallFunctionError 检测和修复智能体调用工具的异常
	CheckAssistantCallFunctionError()

	// GetToolUsage 获取工具调用统计情况
	GetToolUsage() messages.CallUsage

	// GetSkillUsage 获取技能调用统计情况
	GetSkillUsage() messages.CallUsage

	// GetTokens 获取令牌数
	GetTokens() int

	// UpdateTokens 更新令牌数
	UpdateTokens(tokens int)

	// GetTokensUsage 获取 Token 使用统计
	GetTokensUsage() config.TokensUsage

	// GetStartTime 获取开始时间
	GetStartTime() int64

	// GetWorkspaceDir 获取工作空间目录
	GetWorkspaceDir() string

	// GetSkill 获取当前使用的技能
	GetSkill() *messages.Skill

	// SetSkill 设置当前使用的技能
	SetSkill(skill *messages.Skill)

	// GetCurrentRunStackIndex 获取当前运行的堆栈序号
	GetCurrentRunStackIndex() int

	// GetUserSessionContext 获取工作流提示上下文
	GetUserSessionContext() IUserWorkflowSessionContext

	// AppendMessage 追加消息
	AppendMessage(message messages.BaseMessage)

	// AppendErrorMessage 追加错误消息
	AppendErrorMessage(message string)

	// AppendOptionMessage 追加选项消息
	AppendOptionMessage(message string)

	// AppendToolResultMessage 追加工具调用结果消息
	AppendToolResultMessage(content string, success bool, toolCallId string)

	// CallTool 调用工具
	CallTool(stacks *[]messages.IWorkflowStack, toolName string, toolCallId string, args map[string]interface{}) (string, error)

	// ForkContext 创建一个上下文，继承当前所有的状态
	ForkContext() IAgentBuildMessageContext

	// GetModelContextMessages 获取可以拼接到模型上下文的消息列表
	GetModelContextMessages() []messages.BaseMessage

	// ForkEmptyContext 创建一个空的上下文
	ForkEmptyContext() IAgentBuildMessageContext

	// GetMemoryFilePath 获取记忆内容文件路径
	GetMemoryFilePath() string

	// LoadMemoryContent 加载记忆内容
	LoadMemoryContent(indexes []string) (string, error)

	// SaveToMemory 保存记忆内容
	SaveToMemory(index int, title string, content string) error

	// LoadMemoryIndexContext 加载记忆索引文件内容
	LoadMemoryIndexContext() (string, error)

	// AppendTokensUsage 追加令牌使用情况
	AppendTokensUsage(usage config.TokensUsage)

	// AppendToolUsage 追加工具调用统计情况
	AppendToolUsage(toolName string, success bool)

	// AppendSkillUsage 追加技能调用统计情况
	AppendSkillUsage(skillName string, success bool)

	// DeleteMessage 根据消息ID删除消息
	DeleteMessage(messageId string) error
}

// IUserWorkflowSessionContext 用户工作流会话上下文接口
type IUserWorkflowSessionContext interface {
	// GetSessionId 获取会话id
	GetSessionId() string

	// GetUserToken 获取用户登录使用token
	GetUserToken() string

	// GetTokens 获取令牌数
	GetTokens() *int

	// GetTitle 获取标题
	GetTitle() string

	// SetTitle 设置标题
	SetTitle(title string)

	// GetUsername 获取用户名
	GetUsername() string

	// GetUser 获取用户信息
	GetUser() *messages.User

	// GetStartTime 获取开始时间
	GetStartTime() int64

	// GetUsedModels 获取模型的使用情况
	GetUsedModels() map[string]config.TokensUsage

	// GetWorkspaceDir 获取工作空间目录
	GetWorkspaceDir() string

	// GetAgentGroups 获取智能体组列表
	GetAgentGroups() []string

	// GetAgentContexts 获取参与本次工作流的所有agent
	GetAgentContexts() []IAgentBuildMessageContext

	// GetIssureBoards 获取当前会话的问题看板列表
	GetIssureBoards() []IIssueBoard

	// AppendIssureBoard 追加问题看板
	AppendIssureBoard(board IIssueBoard)

	// GetIssureBoardMessageQueue 获取任务看板消息队列,如果不存在则创建一个
	GetIssureBoardMessageQueue(issueBoardId string) *[]IIssueBoardSessionMessage

	// GetAllIssureBoardMessageQueue 获取所有任务看板消息队列
	GetAllIssureBoardMessageQueue() map[string][]IIssueBoardSessionMessage

	// AppendIssureBoardMessageQueue 追加任务看板消息队列
	AppendIssureBoardMessageQueue(issueBoardId string, message IIssueBoardSessionMessage) error

	// DeleteIssureBoardMessage 删除任务看板消息
	DeleteIssureBoardMessage(issueBoardId string) error

	// GetIssureBoardExecuteStack 获取任务看板执行堆栈
	GetIssureBoardExecuteStack() map[string][]IssureBoardStack

	// GetRunAgentOrGroupMessageQueue 获取运行智能体或群智能体消息队列
	GetRunAgentOrGroupMessageQueue() []AgentOrGroupSessionMessage

	// GetRunAgentOrGroupMessageStack 获取运行智能体或群智能体执行堆栈
	GetRunAgentOrGroupMessageStack() *[]messages.IWorkflowStack

	// LoadAgentContext 加载智能体上下文
	LoadAgentContext(agentName string) (IAgentBuildMessageContext, error)

	// AppendModelUsage 追加模型使用情况
	AppendModelUsage(modelId string, usage config.TokensUsage)

	// AppendAgentGroup 追加智能体组
	AppendAgentGroup(agentGroupName string)
}

// IWorkflowPromptContextManager 工作流上下文管理器接口
type IWorkflowPromptContextManager interface {
	// CreateContext 创建一个上下文
	CreateContext(username string, userToken string) (IUserWorkflowSessionContext, error)

	// GetContext 获取上下文
	GetContext(username string, userToken string) (IUserWorkflowSessionContext, error)

	// SaveContext 保存上下文
	SaveContext(context IUserWorkflowSessionContext) error

	// SaveAgentContext 保存智能体上下文
	SaveAgentContext(agentContext IAgentBuildMessageContext) error

	// GetUserLatestSession 获取用户的最新会话 ID
	GetUserLatestSession(username string) (*string, error)

	// GetUserHistorySessions 获取用户的会话历史记录
	GetUserHistorySessions(username string) ([]messages.WorkflowContextHistoryHeader, error)

	// DeleteSession 删除指定会话及其本地文件
	DeleteSession(sessionId string) error

	// UpdateSessionTitle 更新会话标题
	UpdateSessionTitle(sessionId string, title string) error
}
