package workflow

import (
	"fmt"
	"path/filepath"
	"power-claw-bot/common/config"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/common/utils"
	"time"
)

// UserSessionMessageContext 用户会话消息上下文，实现 IUserWorkflowSessionContext 接口
type UserSessionMessageContext struct {
	// 用户信息
	user *messages.User
	// 用户管理器
	userManager interfaces.IUserManager
	// 日志记录器
	logger interfaces.ILogger
	// 用户登录使用token
	userToken string

	Tokens                      *int
	Title                       string
	Username                    string
	StartTime                   int64
	UsedModels                  map[string]config.TokensUsage
	WorkspaceDir                string
	AgentContexts               []interfaces.IAgentBuildMessageContext
	SessionId                   string
	IssureBoards                []interfaces.IIssueBoard
	IssureBoardMessageQueue     map[string][]interfaces.IIssueBoardSessionMessage
	IssureBoardExecuteStack     map[string][]interfaces.IssureBoardStack
	RunAgentOrGroupMessageQueue []interfaces.AgentOrGroupSessionMessage
	RunAgentOrGroupMessageStack []messages.IWorkflowStack
	AgentGroups                 []string
}

// NewUserSessionMessageContext 创建用户会话消息上下文
func NewUserSessionMessageContext() *UserSessionMessageContext {
	return &UserSessionMessageContext{
		AgentContexts:               make([]interfaces.IAgentBuildMessageContext, 0),
		AgentGroups:                 make([]string, 0),
		IssureBoards:                make([]interfaces.IIssueBoard, 0),
		IssureBoardMessageQueue:     make(map[string][]interfaces.IIssueBoardSessionMessage),
		IssureBoardExecuteStack:     make(map[string][]interfaces.IssureBoardStack),
		RunAgentOrGroupMessageQueue: make([]interfaces.AgentOrGroupSessionMessage, 0),
		RunAgentOrGroupMessageStack: make([]messages.IWorkflowStack, 0),
		UsedModels:                  make(map[string]config.TokensUsage),
		userManager:                 serverids.GetUserManager(),
		logger:                      serverids.GetLogger(),
	}
}

// GetSessionId 获取会话id
func (c *UserSessionMessageContext) GetSessionId() string {
	return c.SessionId
}

// GetTokens 获取令牌数
func (c *UserSessionMessageContext) GetTokens() *int {
	return c.Tokens
}

// GetTitle 获取标题
func (c *UserSessionMessageContext) GetTitle() string {
	return c.Title
}

// SetTitle 设置标题
func (c *UserSessionMessageContext) SetTitle(title string) {
	c.Title = title
}

// GetUsername 获取用户名
func (c *UserSessionMessageContext) GetUsername() string {
	return c.Username
}

// GetUser 获取用户信息
func (c *UserSessionMessageContext) GetUser() *messages.User {
	if c.user != nil {
		return c.user
	}
	var err error
	if c.user, err = c.userManager.GetUser(c.Username); err != nil {
		c.logger.Error(fmt.Sprintf("[SessionRuntime] 获取用户 %s 失败: %v", c.Username, err))
		return nil
	}
	return c.user
}

// GetStartTime 获取开始时间
func (c *UserSessionMessageContext) GetStartTime() int64 {
	return c.StartTime
}

// GetUsedModels 获取模型的使用情况
func (c *UserSessionMessageContext) GetUsedModels() map[string]config.TokensUsage {
	return c.UsedModels
}

// GetWorkspaceDir 获取工作空间目录
func (c *UserSessionMessageContext) GetWorkspaceDir() string {
	return c.WorkspaceDir
}

// GetAgentGroups 获取智能体组列表
func (c *UserSessionMessageContext) GetAgentGroups() []string {
	return c.AgentGroups
}

// GetAgentContexts 获取参与本次工作流的所有agent
func (c *UserSessionMessageContext) GetAgentContexts() []interfaces.IAgentBuildMessageContext {
	return c.AgentContexts
}

// GetIssureBoards 获取当前会话的问题看板列表
func (c *UserSessionMessageContext) GetIssureBoards() []interfaces.IIssueBoard {
	return c.IssureBoards
}

// AppendIssureBoard 追加问题看板
func (c *UserSessionMessageContext) AppendIssureBoard(board interfaces.IIssueBoard) {
	c.IssureBoards = append(c.IssureBoards, board)
}

// GetAllIssureBoardMessageQueue 获取所有任务看板消息队列
func (c *UserSessionMessageContext) GetAllIssureBoardMessageQueue() map[string][]interfaces.IIssueBoardSessionMessage {
	queue := c.IssureBoardMessageQueue
	return queue
}

// GetIssureBoardMessageQueue 获取任务看板消息队列
func (c *UserSessionMessageContext) GetIssureBoardMessageQueue(issueBoardId string) *[]interfaces.IIssueBoardSessionMessage {
	// return c.IssureBoardMessageQueue
	if issueBoardId == "" {
		return nil
	}

	if c.IssureBoardMessageQueue[issueBoardId] == nil {
		c.IssureBoardMessageQueue[issueBoardId] = make([]interfaces.IIssueBoardSessionMessage, 0)
		c.IssureBoardExecuteStack[issueBoardId] = make([]interfaces.IssureBoardStack, 0)
	}

	list := c.IssureBoardMessageQueue[issueBoardId]
	return &list
}

// AppendIssureBoardMessageQueue 追加任务看板消息队列
func (c *UserSessionMessageContext) AppendIssureBoardMessageQueue(issueBoardId string, message interfaces.IIssueBoardSessionMessage) error {
	queue := c.GetIssureBoardMessageQueue(issueBoardId)
	if queue == nil {
		return fmt.Errorf("问题看板 %s 不存在", issueBoardId)
	}
	*queue = append(*queue, message)
	return nil
}

// DeleteIssureBoardMessage 删除任务看板消息
func (c *UserSessionMessageContext) DeleteIssureBoardMessage(issueBoardId string) error {
	if issueBoardId == "" {
		return fmt.Errorf("问题看板ID不能为空")
	}
	delete(c.IssureBoardMessageQueue, issueBoardId)
	delete(c.IssureBoardExecuteStack, issueBoardId)
	// delete(c.IssureBoards, issueBoardId)
	c.IssureBoards = utils.RemoveElementByPredicate(c.IssureBoards, func(board interfaces.IIssueBoard) bool {
		return board.IssueBoardId == issueBoardId
	})
	return nil
}

// GetIssureBoardExecuteStack 获取任务看板执行堆栈
func (c *UserSessionMessageContext) GetIssureBoardExecuteStack() map[string][]interfaces.IssureBoardStack {
	return c.IssureBoardExecuteStack
}

// GetRunAgentOrGroupMessageQueue 获取运行智能体或群智能体消息队列
func (c *UserSessionMessageContext) GetRunAgentOrGroupMessageQueue() []interfaces.AgentOrGroupSessionMessage {
	return c.RunAgentOrGroupMessageQueue
}

// GetRunAgentOrGroupMessageStack 获取运行智能体或群智能体执行堆栈
func (c *UserSessionMessageContext) GetRunAgentOrGroupMessageStack() *[]messages.IWorkflowStack {
	return &c.RunAgentOrGroupMessageStack
}

// LoadAgentContext 加载智能体上下文
func (c *UserSessionMessageContext) LoadAgentContext(agentName string) (interfaces.IAgentBuildMessageContext, error) {
	// 如果已经存在该智能体的上下文，直接返回
	if agentName != "" {
		for _, ac := range c.AgentContexts {
			if ac.GetAgent() != nil && ac.GetAgent().Name == agentName {
				return ac, nil
			}
		}
	}
	agentManager := serverids.GetAgentManager()
	localAgent := agentManager.GetAgent(agentName)
	if localAgent == nil {
		return nil, fmt.Errorf("智能体 %s 不存在", agentName)
	}
	// 创建新的智能体上下文
	agentContext := NewAgentBuildMessageContext()
	agentContext.UserSessionContext = c
	agentContext.Agent = localAgent
	agentContext.StartTime = time.Now().UnixMilli()

	// 设置工作空间目录
	agentContext.WorkspaceDir = filepath.Join(c.WorkspaceDir, agentName)

	// 添加到上下文列表
	c.AgentContexts = append(c.AgentContexts, agentContext)

	return agentContext, nil
}

// AppendModelUsage 追加模型使用情况
func (c *UserSessionMessageContext) AppendModelUsage(modelId string, usage config.TokensUsage) {
	if c.UsedModels == nil {
		c.UsedModels = make(map[string]config.TokensUsage)
	}

	existing := c.UsedModels[modelId]
	existing.PromptTokens += usage.PromptTokens
	existing.CompletionTokens += usage.CompletionTokens
	existing.TotalTokens += usage.TotalTokens
	existing.CacheTokens += usage.CacheTokens
	c.UsedModels[modelId] = existing
}

// AppendAgentGroup 追加智能体组
func (c *UserSessionMessageContext) AppendAgentGroup(agentGroupName string) {
	for _, g := range c.AgentGroups {
		if g == agentGroupName {
			return
		}
	}
	c.AgentGroups = append(c.AgentGroups, agentGroupName)
}

func int64Ptr(v int64) *int64 {
	return &v
}

func (c *UserSessionMessageContext) GetUserToken() string {
	return c.userToken
}
