package memory

import (
	"fmt"
	"math"
	"power-claw-bot/common/config"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/memory/utils"
)

// ContextAutoCompact 上下文自动压缩实现类
type ContextAutoCompact struct {
	config     interfaces.IPowerClawConfig
	logger     interfaces.ILogger
	middleware interfaces.IMessageOrientedMiddleware
}

// compactAgent 用于上下文压缩的专用 Agent
var compactAgent = messages.Agent{
	IsFake:       true,
	Name:         "ContextCompactAgent",
	Describe:     "专门用于压缩和摘要对话上下文的智能体",
	SystemPrompt: "你是一个专业的对话上下文压缩助手。你的任务是分析对话历史并生成简洁准确的摘要。\n请遵循以下原则：\n1. 保留关键信息：用户的主要需求、重要决策、关键数据\n2. 保持逻辑连贯：确保摘要能支撑后续对话的理解\n3. 去除冗余：省略重复内容、过渡语句、已完成的细节过程\n4. 结构化呈现：使用清晰的结构组织摘要内容\n\n输出格式要求：\n- 使用简洁的描述输出摘要",
	IsEnabled:    boolPtr(true),
	Temperature:  float64Ptr(1),
}

// NewContextAutoCompact 创建上下文自动压缩器
func NewContextAutoCompact() *ContextAutoCompact {
	return &ContextAutoCompact{
		config:     serverids.GetPowerClawConfig(),
		logger:     serverids.GetLogger(),
		middleware: serverids.GetMessageOrientedMiddleware(),
	}
}

// getCompactConfig 获取压缩策略配置
func (c *ContextAutoCompact) getCompactConfig() config.ContextCompactStrategyConfig {
	return c.config.GetContextCompactStrategyConfig()
}

// AutoCompact 自动压缩上下文
// 内部会自行判断是否需要压缩，根据配置的阈值和模型最大上下文长度
func (c *ContextAutoCompact) AutoCompact(context interfaces.IAgentBuildMessageContext) (interfaces.CompactResult, error) {
	compactConfig := c.getCompactConfig()

	// 检查是否启用压缩
	if !compactConfig.Enabled {
		return interfaces.CompactResult{
			Compacted:    false,
			BeforeTokens: c.estimateTokens(context.GetMessages()),
			AfterTokens:  c.estimateTokens(context.GetMessages()),
			Reason:       "自动压缩已禁用",
		}, nil
	}

	msgs := context.GetModelContextMessages()
	if len(msgs) == 0 {
		return interfaces.CompactResult{
			Compacted:    false,
			BeforeTokens: 0,
			AfterTokens:  0,
			Reason:       "消息列表为空",
		}, nil
	}

	// 获取模型最大上下文长度
	modelMaxTokens := c.getModelMaxContextLength(context)

	// 计算当前消息的总 token 数
	currentTokens := c.estimateTokens(msgs)

	// 判断是否触发压缩
	shouldCompact, reason := c.checkShouldCompact(currentTokens, modelMaxTokens, compactConfig)

	if !shouldCompact {
		return interfaces.CompactResult{
			Compacted:    false,
			BeforeTokens: currentTokens,
			AfterTokens:  currentTokens,
			Reason:       reason,
		}, nil
	}

	// 执行摘要压缩策略
	compactResult, err := c.summarizeCompact(context)
	if err != nil {
		return interfaces.CompactResult{}, err
	}

	afterTokens := c.estimateTokens(context.GetMessages())
	// UpdateTokens 更新令牌数
	context.UpdateTokens(afterTokens)

	c.middleware.SendMessageEvent(context.GetUserSessionContext().GetSessionId(), context.GetAgent(), enums.ChannelMessageTypeUpdateAgentTokens, &messages.UpdateAgentTokensEventData{
		AgentName: context.GetAgent().Name,
		Tokens:    afterTokens,
	})

	// 如果压缩成功，记录选项消息
	if compactResult.Compacted {
		context.AppendOptionMessage(fmt.Sprintf("自动压缩: 上下文已压缩，%d tokens → %d tokens", currentTokens, afterTokens))
	}

	if !compactResult.Compacted {
		reason = "压缩条件不满足（消息数不足或其他原因）"
	}

	return interfaces.CompactResult{
		Compacted:         compactResult.Compacted,
		BeforeTokens:      currentTokens,
		AfterTokens:       afterTokens,
		Reason:            reason,
		Summary:           compactResult.Summary,
		CompactedMessages: compactResult.CompactedMessages,
	}, nil
}

// checkShouldCompact 检查是否应该压缩上下文
func (c *ContextAutoCompact) checkShouldCompact(currentTokens int, modelMaxTokens int, compactConfig config.ContextCompactStrategyConfig) (bool, string) {
	// 优先使用百分比阈值
	if compactConfig.PercentageThreshold > 0 {
		threshold := float64(modelMaxTokens) * compactConfig.PercentageThreshold
		if float64(currentTokens) < threshold {
			return false, fmt.Sprintf("当前 Token 数 %d 小于百分比阈值 %.0f%% (%d)", currentTokens, compactConfig.PercentageThreshold*100, int(threshold))
		}
		return true, ""
	}

	// 其次使用固定 token 阈值
	if compactConfig.ThresholdTokens > 0 {
		if currentTokens < compactConfig.ThresholdTokens {
			return false, fmt.Sprintf("当前 Token 数 %d 小于阈值 %d", currentTokens, compactConfig.ThresholdTokens)
		}
		return true, ""
	}

	// 默认使用 80% 阈值
	defaultThreshold := float64(modelMaxTokens) * 0.8
	if float64(currentTokens) < defaultThreshold {
		return false, fmt.Sprintf("当前 Token 数 %d 小于默认阈值 80%% (%d)", currentTokens, int(defaultThreshold))
	}

	return true, ""
}

// getTargetTokens 获取目标 Token 数
func (c *ContextAutoCompact) getTargetTokens(modelMaxTokens int, compactConfig config.ContextCompactStrategyConfig) int {
	// 优先使用目标百分比
	if compactConfig.TargetPercentage > 0 {
		return int(float64(modelMaxTokens) * compactConfig.TargetPercentage)
	}

	// 其次使用固定目标 token 数
	if compactConfig.TargetTokens > 0 {
		return compactConfig.TargetTokens
	}

	// 默认使用 40%
	return int(float64(modelMaxTokens) * 0.4)
}

// estimateTokens 估计消息的 token 数量
func (c *ContextAutoCompact) estimateTokens(msgs []messages.BaseMessage) int {
	return utils.EstimateTokensForMessages(msgs)
}

// getModelMaxContextLength 获取当前 Agent 使用的模型的最大上下文长度
// 如果配置了多个模型，返回其中最小的上下文长度
func (c *ContextAutoCompact) getModelMaxContextLength(context interfaces.IAgentBuildMessageContext) int {
	agent := context.GetAgent()
	if agent == nil || len(agent.Models) == 0 {
		return 128000 // 默认 128K
	}

	// 获取所有模型中最小的上下文长度
	minContextLength := math.MaxInt64
	for _, modelId := range agent.Models {
		modelInfo := config.GetStaticModelInfo(modelId)
		if modelInfo != nil {
			if modelInfo.MaxContextTokenLength < minContextLength {
				minContextLength = modelInfo.MaxContextTokenLength
			}
		}
	}

	// 如果没有找到有效的模型信息，返回默认值
	if minContextLength == math.MaxInt64 {
		return 128000 // 默认 128K
	}

	return minContextLength
}

// summarizeCompact 摘要压缩策略
// 将旧消息生成摘要，替换原始消息
func (c *ContextAutoCompact) summarizeCompact(context interfaces.IAgentBuildMessageContext) (interfaces.CompactResult, error) {
	msgs := context.GetModelContextMessages()
	compactConfig := c.getCompactConfig()
	reserveCount := compactConfig.ReserveRecentMessages
	minMessages := compactConfig.MinMessagesToCompact

	if reserveCount <= 0 {
		reserveCount = 4
	}
	if minMessages <= 0 {
		minMessages = 2
	}

	// 确定可压缩的消息范围（跳过系统消息）
	startIndex := 0

	// 计算需要保留的最近消息的起始索引
	reserveStartIndex := int(math.Max(float64(startIndex), float64(len(msgs)-reserveCount)))

	// 检查是否有足够的消息进行压缩
	if reserveStartIndex-startIndex < minMessages {
		return interfaces.CompactResult{Compacted: false}, nil
	}

	// 获取需要压缩的消息
	compactedMessages := msgs[startIndex:reserveStartIndex]

	// 生成摘要
	summary, err := c.generateSummary(context, compactedMessages)
	if err != nil {
		return interfaces.CompactResult{}, err
	}

	// 创建摘要消息
	summaryMessage := messages.NewAssistantMessage("[历史对话摘要]\n"+summary, "")

	// 构建新的消息列表
	newMessages := make([]messages.BaseMessage, 0)
	newMessages = append(newMessages, summaryMessage)
	newMessages = append(newMessages, msgs[reserveStartIndex:]...)

	// 更新上下文中的消息
	// 通过清空并重新追加来更新消息列表
	existingMessages := context.GetMessages()
	existingMessages = existingMessages[:0]
	existingMessages = append(existingMessages, newMessages...)

	return interfaces.CompactResult{
		Compacted:         true,
		Summary:           summary,
		CompactedMessages: compactedMessages,
	}, nil
}

// generateSummary 生成消息摘要
func (c *ContextAutoCompact) generateSummary(agentContext interfaces.IAgentBuildMessageContext, msgs []messages.BaseMessage) (string, error) {
	// 构建消息文本
	messagesText := ""
	for _, msg := range msgs {
		messagesText += fmt.Sprintf("%s : \n%s\n\n", msg.Role, msg.Content)
	}

	// 创建临时上下文
	tmpAgentContext := agentContext.ForkContext()
	tmpAgentContext.SetAgent(&compactAgent)
	tmpAgentContext.AppendMessage(messages.NewUserMessage(messagesText, agentContext.GetAgent().Name, nil))

	// 获取 ai 对话接口
	model := serverids.GetModel()
	if model == nil {
		return "", fmt.Errorf("未找到模型服务")
	}

	// 调用模型生成摘要
	res, err := model.Chat(tmpAgentContext)
	if err != nil {
		return "", fmt.Errorf("生成摘要失败: %w", err)
	}

	summary := res.Content
	if c.logger != nil {
		c.logger.Debug(fmt.Sprintf("模型摘要: %s", summary))
	}

	return summary, nil
}
