package workflow

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/config"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"strconv"
	"sync"

)

const maxMemoryItems = 200
const CurrentMessageVersion = 1

// AgentBuildMessageContext 智能体构建消息上下文实现
type AgentBuildMessageContext struct {
	CurrentRunStackIndex int
	Agent                *messages.Agent
	Messages             []messages.BaseMessage
	Success              bool
	Tokens               int
	TokensUsage          config.TokensUsage
	StartTime            int64
	EndTime              int64
	UseModels            []messages.AgentUseModel
	WorkspaceDir         string
	MessageChannel       interfaces.IMessageChannel
	Skill                *messages.Skill
	UserSessionContext   interfaces.IUserWorkflowSessionContext
	ToolUsage            messages.CallUsage
	SkillUsage           messages.CallUsage
	MessageVersion       int32 // 消息版本

	logger                  interfaces.ILogger
	toolsManager            interfaces.IToolsManager
	userToolsLibraryManager interfaces.IUserToolsLibraryManager
	config                  interfaces.IPowerClawConfig
	agentManager            interfaces.IAgentManager
	hookManager             interfaces.IMessageHookManager
	messageMutex            sync.Mutex
}

// NewAgentBuildMessageContext 创建智能体构建消息上下文
func NewAgentBuildMessageContext() *AgentBuildMessageContext {
	logger := serverids.GetLogger()
	toolsManager := serverids.GetToolsManager()
	config := serverids.GetPowerClawConfig()
	agentManager := serverids.GetAgentManager()
	toolUsage := messages.NewCallUsage()
	skillUsage := messages.NewCallUsage()

	return &AgentBuildMessageContext{
		Messages:                make([]messages.BaseMessage, 0),
		ToolUsage:               toolUsage,
		SkillUsage:              skillUsage,
		logger:                  logger,
		toolsManager:            toolsManager,
		config:                  config,
		agentManager:            agentManager,
		MessageVersion:          CurrentMessageVersion,
		hookManager:             serverids.GetMessageHookManager(),
		userToolsLibraryManager: serverids.GetUserToolsLibraryManager(),
	}
}

// GetAgent 获取智能体
func (c *AgentBuildMessageContext) GetAgent() *messages.Agent {
	return c.Agent
}

// SetAgent 设置智能体
func (c *AgentBuildMessageContext) SetAgent(agent *messages.Agent) {
	c.Agent = agent
}

// GetMessages 获取消息
func (c *AgentBuildMessageContext) GetMessages() []messages.BaseMessage {
	return c.Messages
}

// UpdateMessage 更新消息列表
func (c *AgentBuildMessageContext) UpdateMessage(messages []messages.BaseMessage) {
	c.Messages = messages
}

func (c *AgentBuildMessageContext) CheckAssistantCallFunctionError() {
	if len(c.Messages) == 0 {
		return
	}

	// 第一步：删除没有对应工具调用的 ToolResult 消息
	// 从 ToolResult 往上找最近的 Assistant 消息，检查 callId 是否匹配 ToolCalls 中的 id
	var filteredMessages []messages.BaseMessage
	for _, msg := range c.Messages {
		if msg.Role == enums.MessageRoleAssistant && msg.Content == "" && len(msg.ToolCalls) == 0 {
			continue
		}

		if msg.Role != enums.MessageRoleAssistant {
			filteredMessages = append(filteredMessages, msg)
			continue
		}

		// 构建 ToolResults 中存在的 CallId 集合
		existingCallIds := make(map[string]struct{})
		for _, tr := range msg.ToolResults {
			existingCallIds[tr.CallId] = struct{}{}
		}

		// 过滤 ToolCalls：删除在 ToolResults 中没有对应 CallId 的项
		var validToolCalls []messages.CallFunction
		validCallIds := make(map[string]struct{})
		for _, tc := range msg.ToolCalls {
			if _, ok := existingCallIds[tc.Id]; ok {
				validToolCalls = append(validToolCalls, tc)
				validCallIds[tc.Id] = struct{}{}
			}
		}

		// 过滤 ToolResults：删除在 ToolCalls 中没有对应项的结果
		var validToolResults []messages.ToolResultMessage
		for _, tr := range msg.ToolResults {
			if _, ok := validCallIds[tr.CallId]; ok {
				validToolResults = append(validToolResults, tr)
			}
		}

		msg.ToolCalls = validToolCalls
		msg.ToolResults = validToolResults

		// 如果过滤后 ToolCalls 和内容都为空则跳过该消息
		if len(msg.ToolCalls) == 0 && msg.Content == "" {
			continue
		}

		filteredMessages = append(filteredMessages, msg)
	}
	c.Messages = filteredMessages
}

// GetToolUsage 获取工具调用统计情况
func (c *AgentBuildMessageContext) GetToolUsage() messages.CallUsage {
	return c.ToolUsage
}

// GetSkillUsage 获取技能调用统计情况
func (c *AgentBuildMessageContext) GetSkillUsage() messages.CallUsage {
	return c.SkillUsage
}

// GetTokens 获取令牌数
func (c *AgentBuildMessageContext) GetTokens() int {
	return c.Tokens
}

// UpdateTokens 更新令牌数
func (c *AgentBuildMessageContext) UpdateTokens(tokens int) {
	c.Tokens = tokens
}

// GetTokensUsage 获取 Token 使用统计
func (c *AgentBuildMessageContext) GetTokensUsage() config.TokensUsage {
	return c.TokensUsage
}

// GetStartTime 获取开始时间
func (c *AgentBuildMessageContext) GetStartTime() int64 {
	return c.StartTime
}

// GetWorkspaceDir 获取工作空间目录
func (c *AgentBuildMessageContext) GetWorkspaceDir() string {
	return c.WorkspaceDir
}

// GetSkill 获取当前使用的技能
func (c *AgentBuildMessageContext) GetSkill() *messages.Skill {
	return c.Skill
}

// SetSkill 设置当前使用的技能
func (c *AgentBuildMessageContext) SetSkill(skill *messages.Skill) {
	c.Skill = skill
}

// GetCurrentRunStackIndex 获取当前运行的堆栈序号
func (c *AgentBuildMessageContext) GetCurrentRunStackIndex() int {
	return c.CurrentRunStackIndex
}

// GetUserSessionContext 获取工作流提示上下文
func (c *AgentBuildMessageContext) GetUserSessionContext() interfaces.IUserWorkflowSessionContext {
	return c.UserSessionContext
}

// AppendMessage 追加消息
func (c *AgentBuildMessageContext) AppendMessage(message messages.BaseMessage) {
	c.Messages = append(c.Messages, message)
}

// AppendErrorMessage 追加错误消息
func (c *AgentBuildMessageContext) AppendErrorMessage(message string) {
	errMsg := messages.NewErrorMessage(message)
	c.AppendMessage(errMsg)
}

// AppendOptionMessage 追加选项消息
func (c *AgentBuildMessageContext) AppendOptionMessage(message string) {
	optMsg := messages.NewOptionMessage(message)
	c.AppendMessage(optMsg)
}

// AppendToolResultMessage 追加工具调用结果消息
func (c *AgentBuildMessageContext) AppendToolResultMessage(content string, success bool, toolCallId string) {
	for i := len(c.Messages) - 1; i >= 0; i-- {
		currentMessage := &c.Messages[i]
		if currentMessage.Role == enums.MessageRoleAssistant && len(currentMessage.ToolCalls) > 0 {
			// 查找匹配的工具调用
			for _, toolCallItem := range currentMessage.ToolCalls {
				if toolCallItem.Id == toolCallId {
					c.appendToolCallResult(currentMessage, messages.ToolResultMessage{
						Content: content,
						Success: success,
						CallId:  toolCallId,
					})
					return
				}
			}
		}
	}
}

// 实现追加工具调用结果消息，需要判断如果已经存在 相同 `callId` 则进行替换，否则进行追加
func (c *AgentBuildMessageContext) appendToolCallResult(message *messages.BaseMessage, toolResultMessage messages.ToolResultMessage) string {
	// 遍历已有的工具调用结果，查找是否存在相同 callId 的记录
	for i, result := range message.ToolResults {
		if result.CallId == toolResultMessage.CallId {
			// 存在相同 callId，替换该条记录
			message.ToolResults[i] = toolResultMessage
			return toolResultMessage.CallId
		}
	}
	// 不存在相同 callId，追加到列表末尾
	message.ToolResults = append(message.ToolResults, toolResultMessage)
	return toolResultMessage.CallId
}

// AppendTokensUsage 追加令牌使用情况
func (c *AgentBuildMessageContext) AppendTokensUsage(usage config.TokensUsage) {
	c.messageMutex.Lock()
	defer c.messageMutex.Unlock()

	c.TokensUsage.PromptTokens += usage.PromptTokens
	c.TokensUsage.CompletionTokens += usage.CompletionTokens
	c.TokensUsage.TotalTokens += usage.TotalTokens
	c.TokensUsage.CacheTokens += usage.CacheTokens
}

// AppendToolUsage 追加工具调用统计情况
func (c *AgentBuildMessageContext) AppendToolUsage(toolName string, success bool) {
	c.messageMutex.Lock()
	defer c.messageMutex.Unlock()

	if success {
		if value, ok := c.ToolUsage.Success[toolName]; ok {
			// key存在，增加调用次数
			c.ToolUsage.Success[toolName] = value + 1
		} else {
			// key不存在，初始化调用次数为1
			c.ToolUsage.Success[toolName] = 1
		}
	} else {
		if value, ok := c.ToolUsage.Fail[toolName]; ok {
			// key存在，增加调用次数
			c.ToolUsage.Fail[toolName] = value + 1
		} else {
			// key不存在，初始化调用次数为1
			c.ToolUsage.Fail[toolName] = 1
		}
	}

}

// AppendSkillUsage 追加技能调用统计情况
func (c *AgentBuildMessageContext) AppendSkillUsage(skillName string, success bool) {
	c.messageMutex.Lock()
	defer c.messageMutex.Unlock()

}

// CallTool 调用工具
func (c *AgentBuildMessageContext) CallTool(stacks *[]messages.IWorkflowStack, toolName string, toolCallId string, args map[string]interface{}) (string, error) {
	if c.toolsManager == nil {
		return "", fmt.Errorf("工具管理器未初始化")
	}

	user := c.UserSessionContext.GetUser()
	// 获取工具列表
	foundTool, err := c.userToolsLibraryManager.GetToolForUserByToolName(user.Id, toolName)
	if err != nil {
		return "", fmt.Errorf("未找到工具: %s, 错误: %w", toolName, err)
	}

	// 构建调用上下文
	callCtx := interfaces.ToolCallContext{
		ToolName:   toolName,
		ToolCallId: toolCallId,
		Context:    c,
		Stacks:     stacks,
	}

	// 执行 before_tool 钩子
	if err := c.hookManager.BeforeTool(&c.UserSessionContext, &callCtx, &args); err != nil {
		return "", err
	}

	// 通过工具库调用工具
	result, err := foundTool.ToolLibrary.Call(&callCtx, args)

	// 将结果转换为字符串
	var resultText string
	if result == nil {
		resultText = ""
	} else if s, ok := result.(string); ok {
		resultText = s
	} else {
		data, _ := json.Marshal(result)
		resultText = string(data)
	}

	// 执行 after_tool 钩子
	c.hookManager.AfterTool(&c.UserSessionContext, &callCtx, resultText)

	if err != nil {
		return "", err
	}

	// 工具结果持久化判断
	// resultText, _ = c.persistToolResultIfNeeded(toolName, resultText)
	return resultText, nil
}

// // persistToolResultIfNeeded 根据配置判断是否需要持久化工具调用结果
// func (c *AgentBuildMessageContext) persistToolResultIfNeeded(toolName string, resultText string) (string, error) {
// 	if c.config == nil {
// 		return resultText, nil
// 	}

// 	toolCallConfig := c.config.GetToolCallConfig()
// 	if !toolCallConfig.EnablePersistResults {
// 		return resultText, nil
// 	}

// 	persistThreshold := toolCallConfig.PersistResultSizeChars
// 	if persistThreshold <= 0 {
// 		persistThreshold = 200
// 	}

// 	if len(resultText) > persistThreshold {
// 		timestamp := time.Now().UnixMilli()
// 		toolResultDir := filepath.Join(c.WorkspaceDir, "toolResult")

// 		if err := os.MkdirAll(toolResultDir, 0755); err != nil {
// 			return resultText, err
// 		}

// 		filePath := filepath.Join(toolResultDir, fmt.Sprintf("%d.txt", timestamp))

// 		persistContent := fmt.Sprintf("工具: %s\n时间: %s\n结果存放路径: %s",
// 			toolName, time.UnixMilli(timestamp).Format(time.RFC3339), filePath)

// 		if err := os.WriteFile(filePath, []byte(resultText), 0644); err != nil {
// 			return resultText, err
// 		}

// 		if c.logger != nil {
// 			c.logger.Info(fmt.Sprintf("工具调用结果已持久化到: %s", filePath))
// 		}
// 		return persistContent, nil
// 	}

// 	return resultText, nil
// }

// ForkContext 创建一个上下文，继承当前所有的状态
func (c *AgentBuildMessageContext) ForkContext() interfaces.IAgentBuildMessageContext {
	newCtx := NewAgentBuildMessageContext()
	newCtx.Agent = c.Agent
	newCtx.Messages = make([]messages.BaseMessage, len(c.Messages))
	copy(newCtx.Messages, c.Messages)
	newCtx.Success = c.Success
	newCtx.Tokens = c.Tokens
	newCtx.TokensUsage = c.TokensUsage
	newCtx.StartTime = c.StartTime
	newCtx.EndTime = c.EndTime
	newCtx.UseModels = c.UseModels
	newCtx.WorkspaceDir = c.WorkspaceDir
	newCtx.MessageChannel = c.MessageChannel
	newCtx.Skill = c.Skill
	newCtx.UserSessionContext = c.UserSessionContext
	newCtx.ToolUsage = c.ToolUsage
	newCtx.SkillUsage = c.SkillUsage
	return newCtx
}

// ForkEmptyContext 创建一个空的上下文
func (c *AgentBuildMessageContext) ForkEmptyContext() interfaces.IAgentBuildMessageContext {
	newCtx := NewAgentBuildMessageContext()
	newCtx.StartTime = c.StartTime
	newCtx.UseModels = c.UseModels
	newCtx.WorkspaceDir = c.WorkspaceDir
	newCtx.UserSessionContext = c.UserSessionContext
	newCtx.ToolUsage = c.ToolUsage
	newCtx.SkillUsage = c.SkillUsage
	return newCtx
}

// GetModelContextMessages 获取可以拼接到模型上下文的消息列表
func (c *AgentBuildMessageContext) GetModelContextMessages() []messages.BaseMessage {
	var result []messages.BaseMessage
	for _, m := range c.Messages {
		role := m.Role
		if role != enums.MessageRoleCommand && role != enums.MessageRoleOption &&
			role != enums.MessageRoleError && role != enums.MessageRoleSystem &&
			role != enums.MessageRoleAskUser && role != enums.MessageRoleUserAnswer {
			result = append(result, m)
		}
	}
	return result
}

// GetMemoryFilePath 获取记忆内容文件路径
func (c *AgentBuildMessageContext) GetMemoryFilePath() string {
	return filepath.Join(c.WorkspaceDir, "memorys", "index.md")
}

// SaveToMemory 保存记忆内容
func (c *AgentBuildMessageContext) SaveToMemory(index int, title string, content string) error {
	if c.WorkspaceDir == "" || c.Agent == nil {
		return fmt.Errorf("工作空间目录或智能体不存在")
	}

	memoryDir := filepath.Join(c.WorkspaceDir, "memorys")
	if err := os.MkdirAll(memoryDir, 0755); err != nil {
		return err
	}

	memoryItemPath := filepath.Join(memoryDir, fmt.Sprintf("memory_%d.md", index))
	if err := os.WriteFile(memoryItemPath, []byte(content), 0644); err != nil {
		return err
	}

	indexFilePath := c.GetMemoryFilePath()
	indexContent := ""

	data, err := os.ReadFile(indexFilePath)
	if err == nil {
		indexContent = string(data)
	} else {
		indexContent = fmt.Sprintf("# %s 的记忆库\n", c.Agent.Name)
	}

	lines := splitLines(indexContent)
	var indexItems []string
	for _, line := range lines {
		if line != "" && len(line) > 0 && line[0] != '#' {
			indexItems = append(indexItems, line)
		}
	}

	existingIndex := -1
	for i, item := range indexItems {
		prefix := fmt.Sprintf("%d.", index)
		if len(item) >= len(prefix) && item[:len(prefix)] == prefix {
			existingIndex = i
			break
		}
	}

	if existingIndex >= 0 {
		indexItems[existingIndex] = fmt.Sprintf("%d. %s", index, title)
	} else {
		indexItems = append(indexItems, fmt.Sprintf("%d. %s", index, title))
	}

	if len(indexItems) > maxMemoryItems {
		indexItems = indexItems[len(indexItems)-maxMemoryItems:]
	}

	newIndexContent := fmt.Sprintf("# %s 的记忆库\n", c.Agent.Name) + joinLines(indexItems)
	return os.WriteFile(indexFilePath, []byte(newIndexContent), 0644)
}

// LoadMemoryIndexContext 加载记忆索引文件内容
func (c *AgentBuildMessageContext) LoadMemoryIndexContext() (string, error) {
	if c.WorkspaceDir == "" {
		return "", fmt.Errorf("工作空间目录不存在")
	}

	indexFilePath := c.GetMemoryFilePath()
	data, err := os.ReadFile(indexFilePath)
	if err != nil {
		return "", nil
	}

	content := string(data)
	return content, nil
}

// LoadMemoryContent 加载记忆内容
func (c *AgentBuildMessageContext) LoadMemoryContent(indexes []string) (string, error) {
	if c.WorkspaceDir == "" {
		return "", fmt.Errorf("工作空间目录不存在")
	}

	var memoryContents []string
	for _, indexStr := range indexes {
		index, err := strconv.Atoi(indexStr)
		if err != nil {
			continue
		}

		memoryItemPath := filepath.Join(c.WorkspaceDir, "memorys", fmt.Sprintf("memory_%d.md", index))
		data, err := os.ReadFile(memoryItemPath)
		if err != nil {
			continue
		}

		memoryContents = append(memoryContents, fmt.Sprintf("# 记忆 %d\n%s", index, string(data)))
	}

	if len(memoryContents) == 0 {
		return "", nil
	}

	result := joinStrings(memoryContents, "\n\n---\n\n")
	return result, nil
}

// DeleteMessage 根据消息ID删除消息（从末尾向前查找）
func (c *AgentBuildMessageContext) DeleteMessage(messageId string) error {
	c.messageMutex.Lock()
	defer c.messageMutex.Unlock()

	for i := len(c.Messages) - 1; i >= 0; i-- {
		if c.Messages[i].Id == messageId {
			c.Messages = append(c.Messages[:i], c.Messages[i+1:]...)
			break
		}
	}

	return nil
}

// 辅助函数
func splitLines(s string) []string {
	var lines []string
	start := 0
	for i := 0; i < len(s); i++ {
		if s[i] == '\n' {
			lines = append(lines, s[start:i])
			start = i + 1
		}
	}
	if start < len(s) {
		lines = append(lines, s[start:])
	}
	return lines
}

func joinLines(lines []string) string {
	result := ""
	for i, line := range lines {
		if i > 0 {
			result += "\n"
		}
		result += line
	}
	return result
}

func joinStrings(strs []string, sep string) string {
	if len(strs) == 0 {
		return ""
	}
	result := strs[0]
	for _, s := range strs[1:] {
		result += sep + s
	}
	return result
}
