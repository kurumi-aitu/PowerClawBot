package ai

import (
	stdctx "context"
	"fmt"
	"io"
	"power-claw-bot/ai/datastructs"
	openaiMessages "power-claw-bot/ai/messages/openai"
	"power-claw-bot/ai/utils"
	"power-claw-bot/common/config"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	commonUtils "power-claw-bot/common/utils"
	"sync"

	openai "github.com/sashabaranov/go-openai"
)

// ModelAI 模型 AI 实现
type ModelAI struct {
	// 工具管理器
	toolsManager interfaces.IToolsManager
	// 智能体管理器
	agentManager interfaces.IAgentManager
	// 技能管理器
	skillManager interfaces.ISkillManager
	// 智能体记忆系统
	agentMemorySystem interfaces.IAgentMemorySystem
	// 消息中间件
	messageMiddleware interfaces.IMessageOrientedMiddleware
	// 日志记录器
	logger interfaces.ILogger
	// 配置
	config interfaces.IPowerClawConfig
	// 终止标志
	aborted bool
	// 当前的取消函数
	currentCancel stdctx.CancelFunc
	// 互斥锁
	mu sync.Mutex
}

// NewModelAI 创建模型 AI 实例
func NewModelAI() *ModelAI {
	toolsManager := serverids.GetToolsManager()
	agentManager := serverids.GetAgentManager()
	skillManager := serverids.GetSkillManager()
	agentMemorySystem := serverids.GetAgentMemorySystem()
	messageMiddleware := serverids.GetMessageOrientedMiddleware()
	logger := serverids.GetLogger()
	config := serverids.GetPowerClawConfig()

	m := &ModelAI{
		toolsManager:      toolsManager,
		agentManager:      agentManager,
		skillManager:      skillManager,
		agentMemorySystem: agentMemorySystem,
		messageMiddleware: messageMiddleware,
		logger:            logger,
		config:            config,
	}
	return m
}

// Abort 终止当前正在进行的流式回复
func (m *ModelAI) Abort() {
	m.mu.Lock()
	defer m.mu.Unlock()

	if m.logger != nil {
		m.logger.Warn("[ModelAI] 收到终止请求，正在中断流式回复")
	}

	if m.currentCancel != nil {
		m.currentCancel()
		m.currentCancel = nil
	}
	m.aborted = true
}

// Chat 处理聊天消息 - 执行单次 API 调用
func (m *ModelAI) Chat(context interfaces.IAgentBuildMessageContext, stack *messages.IWorkflowStack) (messages.BaseMessage, error) {
	m.aborted = false
	m.currentCancel = nil

	result, err := m.callAPIStream(context, stack)
	// 处理助手调用工具异常
	if err != nil {
		// 检查是否是助手调用工具异常
		if commonUtils.IsAssistantCallFunctionError(err) {
			context.CheckAssistantCallFunctionError()
			result, err = m.callAPIStream(context, stack)
			if err != nil {
				return messages.BaseMessage{}, err
			}
		} else {
			return messages.BaseMessage{}, err
		}
	}

	m.logger.Debug(fmt.Sprintf("[ModelAI] API 调用完成，助手响应长度: %d, 工具调用数: %d",
		len(result.Content), len(result.ToolCalls)))

	// 整理记忆
	m.agentMemorySystem.ArchiveMemory(context)

	// 统计 tokens 并累加到 context
	context.AppendTokensUsage(result.Usage)
	if result.UseModelId != "" {
		context.GetUserSessionContext().AppendModelUsage(result.UseModelId, result.Usage)
		if m.config != nil {
			m.config.AppendModelTokenUsage(result.UseModelId, result.Usage)
		}
	}

	return *result, nil
}

// getUseModelInfos 获取要使用的模型信息列表
func (m *ModelAI) getUseModelInfos(context interfaces.IAgentBuildMessageContext) []config.UseModelContext {
	agent := context.GetAgent()
	var useModels []config.UseModelContext

	if agent == nil || len(agent.Models) == 0 {
		useModels = m.config.GetUseModelContext()
	} else {
		allModels := m.config.GetUseModelContext()
		for _, modelID := range agent.Models {
			for _, item := range allModels {
				if item.ID == modelID {
					useModels = append(useModels, item)
					break
				}
			}
		}
	}

	// 过滤掉被禁用的模型
	var enabledModels []config.UseModelContext
	for _, model := range useModels {
		if model.IsEnable {
			enabledModels = append(enabledModels, model)
		}
	}

	if len(enabledModels) == 0 && len(useModels) > 0 && m.logger != nil {
		m.logger.Warn("[ModelAI] 所有配置的模型都已被禁用，请至少启用一个模型")
	}

	return enabledModels
}

// callAPIStream 调用API流式处理
func (m *ModelAI) callAPIStream(context interfaces.IAgentBuildMessageContext, stack *messages.IWorkflowStack) (*messages.BaseMessage, error) {
	modelsToUse := m.getUseModelInfos(context)

	var errors []datastructs.ErrorInfo

	for _, modelContext := range modelsToUse {
		for i := 0; i < len(modelContext.APIKeys); i++ {
			if m.aborted {
				return nil, NewAbortError("")
			}

			result, err := m.streamMessage(modelContext, context, stack)
			if err != nil {
				errorMsg := err.Error()
				errors = append(errors, datastructs.ErrorInfo{
					ModelID:  modelContext.ID,
					KeyIndex: i,
					Error:    errorMsg,
				})

				m.logger.Error(fmt.Sprintf("[ModelAI] 模型 %s 的第 %d/%d 个API Key失败: %s",
					modelContext.ID, i+1, len(modelContext.APIKeys), errorMsg), err)

				continue
			}

			result.UseModelId = modelContext.ID
			return result, nil
		}

		m.logger.Error("[ModelAI] 模型 %s 的所有 %d 个API Key都失败",
			modelContext.ID, len(modelContext.APIKeys))
	}

	// 所有模型和 API Key 都失败
	errorDetails := utils.FormatErrors(errors, modelsToUse)
	return nil, fmt.Errorf("%s", errorDetails)
}

// streamMessage 执行单次模型对话的流式处理
func (m *ModelAI) streamMessage(modelContext config.UseModelContext, context interfaces.IAgentBuildMessageContext, stack *messages.IWorkflowStack) (*messages.BaseMessage, error) {
	staticModelInfo := config.GetStaticModelInfo(modelContext.ID)
	if staticModelInfo == nil {
		return nil, fmt.Errorf("未找到模型信息: %s", modelContext.ID)
	}

	// 获取当前使用的 API Key
	if len(modelContext.APIKeys) == 0 {
		return nil, fmt.Errorf("模型 %s 没有可用的 API Key", modelContext.ID)
	}
	apiKey := modelContext.APIKeys[0]

	// 构建消息
	oaiMessages, err := openaiMessages.BuildMessages(context, stack, m.agentManager, m.skillManager, m.config, m.logger, m.agentMemorySystem)
	if err != nil {
		return nil, fmt.Errorf("构建消息失败: %w", err)
	}

	// 构建工具列表
	tools, err := openaiMessages.BuildTools(context, m.toolsManager, stack)
	if err != nil {
		return nil, fmt.Errorf("构建工具列表失败: %w", err)
	}

	temperature := float32(modelContext.Temperature)
	if temperature == 0 {
		temperature = 1
	}

	// 记录模型执行信息
	agent := context.GetAgent()
	agentName := "N/A"
	isFake := false
	if agent != nil {
		agentName = agent.Name
		isFake = agent.IsFake
	}
	toolNames := "无"
	if len(tools) > 0 {
		names := make([]string, len(tools))
		for i, t := range tools {
			names[i] = t.Function.Name
		}
		toolNames = fmt.Sprintf("%v", names)
	}
	m.logger.Info("[ModelAI] ========== 模型执行信息 ==========")
	m.logger.Info(fmt.Sprintf("[ModelAI] Agent名称: %s", agentName))
	m.logger.Info(fmt.Sprintf("[ModelAI] 是否是临时智能体: %v", isFake))
	m.logger.Info(fmt.Sprintf("[ModelAI] 模型名称: %s (%s)", staticModelInfo.ModelName, modelContext.ID))
	m.logger.Info(fmt.Sprintf("[ModelAI] 可用工具 (%d): %s", len(tools), toolNames))
	m.logger.Info("[ModelAI] =====================================")

	// 检查是否已被终止
	if m.aborted {
		return nil, NewAbortError("")
	}

	// 创建可取消的 context
	ctx, cancel := stdctx.WithCancel(stdctx.Background())
	m.currentCancel = cancel

	defer func() {
		cancel()
		m.currentCancel = nil
	}()

	// 创建 OpenAI 客户端
	clientConfig := openai.DefaultConfig(apiKey)
	clientConfig.BaseURL = staticModelInfo.BaseURL
	client := openai.NewClientWithConfig(clientConfig)

	// 构建请求
	req := openai.ChatCompletionRequest{
		Model:       staticModelInfo.ModelName,
		Messages:    oaiMessages,
		Temperature: temperature,
		Stream:      true,
		StreamOptions: &openai.StreamOptions{
			IncludeUsage: true,
		},
	}

	if len(tools) > 0 {
		req.Tools = tools
	}

	// 如果是推理模型且开启了思考模式
	if staticModelInfo.Reasoning && m.config.GetChatSettings().ShowThinking {
		req.ReasoningEffort = "low"
	}

	// 发起流式请求
	stream, err := client.CreateChatCompletionStream(ctx, req)
	if err != nil {
		return nil, fmt.Errorf("创建流式请求失败: %w", err)
	}
	defer stream.Close()

	assistant := messages.NewAssistantMessage("", "")
	var response openai.ChatCompletionStreamResponse

	reason_off := false

	for {
		// 检查是否已被终止
		if m.aborted {
			return nil, NewAbortError("")
		}

		response, err = stream.Recv()
		if err == io.EOF {
			break
		}
		if err != nil {
			// 检查是否是取消错误
			if ctx.Err() != nil {
				return nil, NewAbortError("")
			}
			return nil, fmt.Errorf("接收流式响应失败: %w", err)
		}

		// 如果有 usage 信息，更新 assistant 使用的 usage 信息
		if response.Usage != nil && response.Usage.TotalTokens > 0 {
			assistant.Usage = config.TokensUsage{
				PromptTokens:     response.Usage.PromptTokens,
				CompletionTokens: response.Usage.CompletionTokens,
				TotalTokens:      response.Usage.TotalTokens,
			}
		}

		if len(response.Choices) > 0 {
			delta := response.Choices[0].Delta

			// 处理推理内容
			if delta.ReasoningContent != "" {
				assistant.ReasonContent += delta.ReasoningContent
				if m.config.GetChatSettings().ShowThinking {
					m.sendThinkingMessage(context, delta.ReasoningContent)
				}
			}

			// 处理普通内容
			if delta.Content != "" {
				// 如果刚从推理内容切换到普通内容，发送思考结束事件
				if !reason_off {
					reason_off = true
					if m.config.GetChatSettings().ShowThinking && assistant.ReasonContent != "" {
						m.sendThinkingDone(context)
					}
				}
				assistant.Content += delta.Content
				m.sendAssistantMessage(context, delta.Content)
			}

			// 处理工具调用
			for _, toolCall := range delta.ToolCalls {
				if toolCall.Index == nil {
					continue
				}
				index := *toolCall.Index
				for len(assistant.ToolCalls) <= index {
					assistant.ToolCalls = append(assistant.ToolCalls, messages.CallFunction{})
				}
				tc := &assistant.ToolCalls[index]
				if toolCall.ID != "" {
					tc.Id = toolCall.ID
				}
				if toolCall.Function.Name != "" {
					tc.Name = toolCall.Function.Name
				}
				if toolCall.Function.Arguments != "" {
					tc.Arguments += toolCall.Function.Arguments
				}
			}

		}
	}

	// 如果流式结束时仍在推理阶段（没有普通内容），发送思考结束事件
	if !reason_off && assistant.ReasonContent != "" && m.config.GetChatSettings().ShowThinking {
		m.sendThinkingDone(context)
	}

	return &assistant, nil
}

// sendAssistantMessage 发送助手消息到消息通道
func (m *ModelAI) sendAssistantMessage(context interfaces.IAgentBuildMessageContext, content string) {
	if m.messageMiddleware == nil {
		return
	}
	agent := context.GetAgent()
	agentName := ""
	if agent != nil {
		agentName = agent.Name
	}
	sessionCtx := context.GetUserSessionContext()
	if sessionCtx == nil {
		return
	}
	m.messageMiddleware.SendMessageEvent(sessionCtx.GetSessionId(), context.GetAgent(), "assistant_message", messages.AssistantMessageEventData{
		Message:   content,
		AgentName: agentName,
	})
}

// sendThinkingMessage 发送智能体思考消息到消息通道
func (m *ModelAI) sendThinkingMessage(context interfaces.IAgentBuildMessageContext, content string) {
	if m.messageMiddleware == nil {
		return
	}
	agent := context.GetAgent()
	agentName := ""
	if agent != nil {
		agentName = agent.Name
	}
	sessionCtx := context.GetUserSessionContext()
	if sessionCtx == nil {
		return
	}
	m.messageMiddleware.SendMessageEvent(sessionCtx.GetSessionId(), context.GetAgent(), enums.ChannelMessageTypeThinkingType, messages.ThinkingMessageEventData{
		Message:   content,
		AgentName: agentName,
	})
}

// sendThinkingDone 发送智能体思考结束事件到消息通道
func (m *ModelAI) sendThinkingDone(context interfaces.IAgentBuildMessageContext) {
	if m.messageMiddleware == nil {
		return
	}
	agent := context.GetAgent()
	agentName := ""
	if agent != nil {
		agentName = agent.Name
	}
	sessionCtx := context.GetUserSessionContext()
	if sessionCtx == nil {
		return
	}
	m.messageMiddleware.SendMessageEvent(sessionCtx.GetSessionId(), context.GetAgent(), enums.ChannelMessageTypeThinkingDone, messages.ThinkingDoneEventData{
		AgentName: agentName,
	})
}
