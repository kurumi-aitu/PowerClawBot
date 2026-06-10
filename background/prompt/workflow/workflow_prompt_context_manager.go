package workflow

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/config"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	promptutils "power-claw-bot/prompt/prompt_utils"
	"regexp"
	"sort"
	"strconv"
	"time"

	"github.com/firasdarwish/ore"

)

// WorkflowPromptContextManager 工作流上下文管理器，实现 IWorkflowPromptContextManager 接口
type WorkflowPromptContextManager struct {
	config       interfaces.IPowerClawConfig
	logger       interfaces.ILogger
	agentManager interfaces.IAgentManager
	skillManager interfaces.ISkillManager
	contextCache *ContextCache
}

// NewWorkflowPromptContextManager 创建工作流上下文管理器
func NewWorkflowPromptContextManager() *WorkflowPromptContextManager {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	agentManager := serverids.GetAgentManager()
	skillManager := serverids.GetSkillManager()

	return &WorkflowPromptContextManager{
		config:       config,
		logger:       logger,
		agentManager: agentManager,
		skillManager: skillManager,
		contextCache: NewContextCache(100, 30*time.Minute),
	}
}

// CreateContext 创建一个上下文
func (m *WorkflowPromptContextManager) CreateContext(username string) (interfaces.IUserWorkflowSessionContext, error) {
	sessionId := fmt.Sprintf("%s-%d", username, time.Now().UnixMilli())
	m.logger.Debug(fmt.Sprintf("[WorkflowPromptContextManager] 开始创建工作流上下文，sessionId: %s", sessionId))

	// 尝试加载已存在的上下文
	existingContext, _ := m.loadContext(sessionId)

	var buildContext *UserSessionMessageContext

	if existingContext != nil {
		if ctx, ok := existingContext.(*UserSessionMessageContext); ok {
			buildContext = ctx
			buildContext.SessionId = sessionId
		}
	}

	if buildContext == nil {
		buildContext = NewUserSessionMessageContext()
		workspaceDir := filepath.Join(m.config.GetRootDir(), "workflow_contexts", sessionId, "workspace")
		os.MkdirAll(workspaceDir, 0755)

		buildContext.WorkspaceDir = workspaceDir
		buildContext.SessionId = sessionId
		buildContext.StartTime = time.Now().UnixMilli()
		buildContext.Username = username
	}
	m.SaveContext(buildContext)
	return buildContext, nil
}

// GetContext 获取上下文
func (m *WorkflowPromptContextManager) GetContext(sessionId string) (interfaces.IUserWorkflowSessionContext, error) {
	return m.loadContext(sessionId)
}

// loadContext 加载上下文
func (m *WorkflowPromptContextManager) loadContext(sessionId string) (interfaces.IUserWorkflowSessionContext, error) {
	m.logger.Debug(fmt.Sprintf("[WorkflowPromptContextManager] 开始加载工作流上下文，sessionId: %s", sessionId))

	// 先查缓存
	cached := m.contextCache.Get(sessionId)
	if cached != nil {
		if ctx, ok := cached.(interfaces.IUserWorkflowSessionContext); ok {
			return ctx, nil
		}
	}

	// 上下文保存目录
	contextDir := filepath.Join(m.config.GetRootDir(), "workflow_contexts", sessionId)
	contextFile := filepath.Join(contextDir, "context.json")

	// 检查上下文文件是否存在
	if _, err := os.Stat(contextFile); os.IsNotExist(err) {
		m.logger.Debug(fmt.Sprintf("[WorkflowPromptContextManager] 上下文文件不存在: %s", contextFile))
		return nil, nil
	}

	// 读取主上下文文件
	data, err := os.ReadFile(contextFile)
	if err != nil {
		return nil, fmt.Errorf("读取上下文文件失败: %w", err)
	}

	var contextData struct {
		AgentNames                  []string                                          `json:"agentNames"`
		WorkspaceDir                string                                            `json:"workspaceDir"`
		StartTime                   int64                                             `json:"startTime"`
		Tokens                      *int                                              `json:"tokens"`
		Title                       string                                            `json:"title"`
		Username                    string                                            `json:"username"`
		AgentGroups                 []string                                          `json:"agentGroups"`
		IssureBoardExecuteStack     map[string][]interfaces.IssureBoardStack          `json:"issureBoardExecuteStack"`
		IssureBoardMessageQueue     map[string][]interfaces.IIssueBoardSessionMessage `json:"issureBoardMessageQueue"`
		IssureBoards                []interfaces.IIssueBoard                          `json:"issureBoards"`
		RunAgentOrGroupMessageQueue []interfaces.AgentOrGroupSessionMessage           `json:"runAgentOrGroupMessageQueue"`
		RunAgentOrGroupMessageStack []messages.IWorkflowStack                         `json:"runAgentOrGroupMessageStack"`
		UsedModels                  map[string]config.TokensUsage                     `json:"usedModels"`
		SessionId                   string                                            `json:"sessionId"`
	}

	if err := json.Unmarshal(data, &contextData); err != nil {
		return nil, fmt.Errorf("解析上下文文件失败: %w", err)
	}

	buildContext := NewUserSessionMessageContext()
	buildContext.WorkspaceDir = contextData.WorkspaceDir
	buildContext.StartTime = contextData.StartTime
	buildContext.Tokens = contextData.Tokens
	buildContext.Username = contextData.Username
	buildContext.Title = contextData.Title
	buildContext.AgentGroups = contextData.AgentGroups
	buildContext.IssureBoardExecuteStack = contextData.IssureBoardExecuteStack
	buildContext.IssureBoardMessageQueue = contextData.IssureBoardMessageQueue
	buildContext.IssureBoards = contextData.IssureBoards
	buildContext.RunAgentOrGroupMessageQueue = contextData.RunAgentOrGroupMessageQueue
	buildContext.RunAgentOrGroupMessageStack = contextData.RunAgentOrGroupMessageStack
	buildContext.SessionId = sessionId
	buildContext.UsedModels = contextData.UsedModels

	// 加载各个智能体的上下文
	for _, agentName := range contextData.AgentNames {
		agentFile := filepath.Join(contextDir, fmt.Sprintf("%s.json", agentName))
		if _, err := os.Stat(agentFile); os.IsNotExist(err) {
			continue
		}

		agentData, err := os.ReadFile(agentFile)
		if err != nil {
			continue
		}

		var agentCtxData struct {
			Messages     json.RawMessage    `json:"messages"`
			Tokens       int                `json:"tokens"`
			StartTime    int64              `json:"startTime"`
			WorkspaceDir string             `json:"workspaceDir"`
			SkillName    string             `json:"skillName"`
			TokensUsage  config.TokensUsage `json:"tokensUsage"`
			ToolUsage    struct {
				Totals  int            `json:"totals"`
				Success map[string]int `json:"success"`
				Fail    map[string]int `json:"fail"`
			} `json:"toolUsage"`
			SkillUsage struct {
				Totals  int            `json:"totals"`
				Success map[string]int `json:"success"`
				Fail    map[string]int `json:"fail"`
			} `json:"skillUsage"`
			MessageVersion int32 `json:"messageVersion"`
		}

		if err := json.Unmarshal(agentData, &agentCtxData); err != nil {
			continue
		}

		agent := m.agentManager.GetAgent(agentName)
		if agent == nil {
			continue
		}

		parsedMessages, err := promptutils.ParseMessages(agentCtxData.Messages, agentCtxData.MessageVersion)
		if err != nil {
			m.logger.Warn(fmt.Sprintf("[WorkflowPromptContextManager] 解析消息失败: %v", err))
			continue
		}

		agentContext := NewAgentBuildMessageContext()
		agentContext.Agent = agent
		agentContext.UserSessionContext = buildContext
		agentContext.Messages = parsedMessages
		agentContext.Tokens = agentCtxData.Tokens
		agentContext.StartTime = agentCtxData.StartTime
		agentContext.WorkspaceDir = agentCtxData.WorkspaceDir
		agentContext.TokensUsage = agentCtxData.TokensUsage
		agentContext.ToolUsage = agentCtxData.ToolUsage
		agentContext.SkillUsage = agentCtxData.SkillUsage
		agentContext.MessageVersion = CurrentMessageVersion

		// 如果有技能名称，加载技能
		skill, _ := m.skillManager.GetSkill(agentCtxData.SkillName)
		if skill != nil {
			agentContext.Skill = skill
		}

		buildContext.AgentContexts = append(buildContext.AgentContexts, agentContext)
	}

	// 存入缓存
	username := extractUsernameFromSessionId(sessionId)
	m.contextCache.Set(sessionId, buildContext, username)

	return buildContext, nil
}

// SaveContext 保存上下文
func (m *WorkflowPromptContextManager) SaveContext(context interfaces.IUserWorkflowSessionContext) error {
	m.logger.Debug(fmt.Sprintf("[WorkflowPromptContextManager] 开始保存工作流上下文，sessionId: %s", context.GetSessionId()))

	contextDir := filepath.Join(m.config.GetRootDir(), "workflow_contexts", context.GetSessionId())
	contextFile := filepath.Join(contextDir, "context.json")

	os.MkdirAll(contextDir, 0755)

	// 构建要保存的主上下文数据
	agentContexts := context.GetAgentContexts()
	var agentNames []string
	for _, ac := range agentContexts {
		if ac.GetAgent() != nil {
			agentNames = append(agentNames, ac.GetAgent().Name)
		}
	}

	contextData := map[string]interface{}{
		"agentNames":                  agentNames,
		"workspaceDir":                context.GetWorkspaceDir(),
		"startTime":                   context.GetStartTime(),
		"tokens":                      context.GetTokens(),
		"title":                       context.GetTitle(),
		"username":                    context.GetUsername(),
		"agentGroups":                 context.GetAgentGroups(),
		"issureBoardExecuteStack":     context.GetIssureBoardExecuteStack(),
		"issureBoardMessageQueue":     context.GetAllIssureBoardMessageQueue(),
		"issureBoards":                context.GetIssureBoards(),
		"runAgentOrGroupMessageQueue": context.GetRunAgentOrGroupMessageQueue(),
		"runAgentOrGroupMessageStack": context.GetRunAgentOrGroupMessageStack(),
		"usedModels":                  context.GetUsedModels(),
		"sessionId":                   context.GetSessionId(),
	}

	data, err := json.MarshalIndent(contextData, "", "  ")
	if err != nil {
		return err
	}
	os.WriteFile(contextFile, data, 0644)

	// 保存每个智能体的上下文
	for _, agentContext := range agentContexts {
		if err := m.SaveAgentContext(agentContext); err != nil {
			m.logger.Warn(fmt.Sprintf("[WorkflowPromptContextManager] 保存智能体上下文失败: %v", err))
		}
	}

	// 更新缓存
	username := context.GetUsername()
	if username == "" {
		username = extractUsernameFromSessionId(context.GetSessionId())
	}
	m.contextCache.Set(context.GetSessionId(), context, username)
	return nil
}

// SaveAgentContext 保存智能体上下文
func (m *WorkflowPromptContextManager) SaveAgentContext(agentContext interfaces.IAgentBuildMessageContext) error {
	agent := agentContext.GetAgent()
	if agent == nil {
		m.logger.Warn("[WorkflowPromptContextManager] 保存智能体上下文失败：智能体为空")
		return errors.New("智能体为空")
	}

	sessionCtx := agentContext.GetUserSessionContext()
	if sessionCtx == nil {
		return errors.New("会话上下文为空")
	}

	sessionId := sessionCtx.GetSessionId()
	if sessionId == "" {
		return errors.New("会话ID为空")
	}

	// 插件处理调用工具异常，修复异常消息
	// agentContext.CheckAssistantCallFunctionError()

	contextDir := filepath.Join(m.config.GetRootDir(), "workflow_contexts", sessionId)
	os.MkdirAll(contextDir, 0755)

	agentFile := filepath.Join(contextDir, fmt.Sprintf("%s.json", agent.Name))

	agentData := map[string]interface{}{
		"messages":       agentContext.GetMessages(),
		"tokens":         agentContext.GetTokens(),
		"startTime":      agentContext.GetStartTime(),
		"workspaceDir":   agentContext.GetWorkspaceDir(),
		"tokensUsage":    agentContext.GetTokensUsage(),
		"skillUsage":     agentContext.GetSkillUsage(),
		"toolUsage":      agentContext.GetToolUsage(),
		"skillName":      "",
		"messageVersion": CurrentMessageVersion,
	}

	if agentContext.GetSkill() != nil {
		agentData["skillName"] = agentContext.GetSkill().Name
	}

	data, _ := json.MarshalIndent(agentData, "", "  ")
	return os.WriteFile(agentFile, data, 0644)
}

// GetUserLatestSession 获取用户的最新会话 ID
func (m *WorkflowPromptContextManager) GetUserLatestSession(username string) (*string, error) {
	if m.logger != nil {
		m.logger.Debug(fmt.Sprintf("[WorkflowPromptContextManager] 查找用户最新会话: %s", username))
	}

	contextsDir := filepath.Join(m.config.GetRootDir(), "workflow_contexts")

	if _, err := os.Stat(contextsDir); os.IsNotExist(err) {
		return nil, nil
	}

	entries, err := os.ReadDir(contextsDir)
	if err != nil {
		return nil, err
	}

	var latestSessionId string
	var latestTimestamp int64

	re := regexp.MustCompile(`^.+?(\d+)$`)

	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		if !startsWith(entry.Name(), username) {
			continue
		}

		matches := re.FindStringSubmatch(entry.Name())
		if len(matches) > 1 {
			timestamp, err := strconv.ParseInt(matches[1], 10, 64)
			if err == nil && timestamp > latestTimestamp {
				latestTimestamp = timestamp
				latestSessionId = entry.Name()
			}
		}
	}

	if latestSessionId != "" {
		return &latestSessionId, nil
	}
	return nil, nil
}

// GetUserHistorySessions 获取用户的会话历史记录
func (m *WorkflowPromptContextManager) GetUserHistorySessions(username string) ([]messages.WorkflowContextHistoryHeader, error) {
	if m.logger != nil {
		m.logger.Debug(fmt.Sprintf("[WorkflowPromptContextManager] 获取用户会话历史: %s", username))
	}

	contextsDir := filepath.Join(m.config.GetRootDir(), "workflow_contexts")

	if _, err := os.Stat(contextsDir); os.IsNotExist(err) {
		return nil, nil
	}

	entries, err := os.ReadDir(contextsDir)
	if err != nil {
		return nil, err
	}

	var historySessions []messages.WorkflowContextHistoryHeader

	re := regexp.MustCompile(`^(.+?)(\d+)$`)

	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}

		sessionId := entry.Name()
		contextFile := filepath.Join(contextsDir, sessionId, "context.json")

		if _, err := os.Stat(contextFile); os.IsNotExist(err) {
			continue
		}

		data, err := os.ReadFile(contextFile)
		if err != nil {
			continue
		}

		var contextData struct {
			Username  string `json:"username"`
			StartTime int64  `json:"startTime"`
			Title     string `json:"title"`
		}

		if err := json.Unmarshal(data, &contextData); err != nil {
			continue
		}

		var sessionUsername string
		var timestamp int64

		if contextData.Username != "" {
			sessionUsername = contextData.Username
			timestamp = contextData.StartTime
		} else {
			matches := re.FindStringSubmatch(sessionId)
			if len(matches) > 2 {
				sessionUsername = matches[1]
				timestamp, _ = strconv.ParseInt(matches[2], 10, 64)
			} else {
				continue
			}
		}

		if sessionUsername == username {
			historySessions = append(historySessions, messages.WorkflowContextHistoryHeader{
				SessionId: sessionId,
				Username:  sessionUsername,
				Timestamp: timestamp,
				Title:     contextData.Title,
			})
		}
	}

	sort.Slice(historySessions, func(i, j int) bool {
		return historySessions[i].Timestamp > historySessions[j].Timestamp
	})

	return historySessions, nil
}

// DeleteSession 删除指定会话及其本地文件
func (m *WorkflowPromptContextManager) DeleteSession(sessionId string) error {
	m.logger.Info(fmt.Sprintf("[WorkflowPromptContextManager] 删除会话: %s", sessionId))

	contextDir := filepath.Join(m.config.GetRootDir(), "workflow_contexts", sessionId)

	// 检查会话目录是否存在
	if _, err := os.Stat(contextDir); os.IsNotExist(err) {
		return fmt.Errorf("会话不存在: %s", sessionId)
	}

	// 从上下文缓存中移除
	m.contextCache.Delete(sessionId)

	// 清理消息中间件中注册的会话（停止消费线程、清理通道和消息队列）
	messageMiddleware := serverids.GetMessageOrientedMiddleware()
	messageMiddleware.ClearSessionMessages(sessionId)
	messageMiddleware.UnregisterMessageChannel(sessionId)

	// 删除整个会话目录（包括 workspace 子目录）
	if err := os.RemoveAll(contextDir); err != nil {
		return fmt.Errorf("删除会话目录失败: %w", err)
	}

	m.logger.Info(fmt.Sprintf("[WorkflowPromptContextManager] 会话已删除: %s", sessionId))
	return nil
}

// UpdateSessionTitle 更新会话标题
func (m *WorkflowPromptContextManager) UpdateSessionTitle(sessionId string, title string) error {
	m.logger.Info(fmt.Sprintf("[WorkflowPromptContextManager] 更新会话标题: %s, 新标题: %s", sessionId, title))

	// 加载会话上下文
	sessionCtx, err := m.loadContext(sessionId)
	if err != nil {
		return fmt.Errorf("加载会话失败: %w", err)
	}
	if sessionCtx == nil {
		return fmt.Errorf("会话不存在: %s", sessionId)
	}

	// 更新标题
	sessionCtx.SetTitle(title)

	// 保存上下文
	if err := m.SaveContext(sessionCtx); err != nil {
		return fmt.Errorf("保存会话失败: %w", err)
	}

	m.logger.Info(fmt.Sprintf("[WorkflowPromptContextManager] 会话标题已更新: %s", sessionId))
	return nil
}

// extractUsernameFromSessionId 从 sessionId 中提取用户名
func extractUsernameFromSessionId(sessionId string) string {
	re := regexp.MustCompile(`^(.+?)(\d+)$`)
	matches := re.FindStringSubmatch(sessionId)
	if len(matches) > 1 {
		return matches[1]
	}
	return sessionId
}

// startsWith 检查字符串是否以指定前缀开头
func startsWith(s, prefix string) bool {
	return len(s) >= len(prefix) && s[:len(prefix)] == prefix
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
	}
}

// Register 将 prompt 相关服务注册到 ore 容器
func Register() {
	ore.RegisterFunc[interfaces.IWorkflowPromptContextManager](ore.Singleton, func(ctx context.Context) (interfaces.IWorkflowPromptContextManager, context.Context) {
		return NewWorkflowPromptContextManager(), ctx
	})
	ore.RegisterFunc[interfaces.IAgentBuildMessageContext](ore.Singleton, func(ctx context.Context) (interfaces.IAgentBuildMessageContext, context.Context) {
		return NewAgentBuildMessageContext(), ctx
	})
	ore.RegisterFunc[interfaces.IHandleCommandMessage](ore.Singleton, func(ctx context.Context) (interfaces.IHandleCommandMessage, context.Context) {
		return NewCommandMessageHandle(), ctx
	})
}
