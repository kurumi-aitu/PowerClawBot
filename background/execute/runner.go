package execute

import (
	"encoding/json"
	"fmt"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/common/utils"
)

// Runner 工作流执行引擎
type Runner struct {
	// 模型
	model interfaces.IModel
	// 状态
	state enums.WorkflowState
	// 消息中间件
	messageMiddleware interfaces.IMessageOrientedMiddleware
	// 命令消息处理器
	commandMessageHandle interfaces.IHandleCommandMessage
	// 配置
	config interfaces.IPowerClawConfig
	// 工作流上下文管理器
	workflowContextManager interfaces.IWorkflowPromptContextManager
	// 智能体记忆系统
	agentMemorySystem interfaces.IAgentMemorySystem
	// 日志
	logger interfaces.ILogger
	// 上下文
	context interfaces.IUserWorkflowSessionContext
}

// NewRunner 创建执行引擎
func NewRunner(workflowContext interfaces.IUserWorkflowSessionContext) *Runner {
	model := serverids.GetModel()
	messageMiddleware := serverids.GetMessageOrientedMiddleware()
	logger := serverids.GetLogger()
	commandMessageHandle := serverids.GetHandleCommandMessage()
	config := serverids.GetPowerClawConfig()
	workflowContextManager := serverids.GetWorkflowPromptContextManager()
	agentMemorySystem := serverids.GetAgentMemorySystem()

	return &Runner{
		model:                  model,
		state:                  enums.WorkflowStateRunning,
		messageMiddleware:      messageMiddleware,
		commandMessageHandle:   commandMessageHandle,
		config:                 config,
		workflowContextManager: workflowContextManager,
		agentMemorySystem:      agentMemorySystem,
		logger:                 logger,
		context:                workflowContext,
	}
}

// Terminate 终止会话
func (r *Runner) Terminate() {
	r.state = enums.WorkflowStateTerminated
	if r.model != nil {
		r.model.Abort()
	}
}

// Run 运行执行引擎
func (r *Runner) Run(stacks *[]messages.IWorkflowStack, session interfaces.IMessageSession, agentName string) error {
	r.state = enums.WorkflowStateRunning
	// 保存上下文
	defer func() {
		// 发送执行结束
		r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), nil, enums.ChannelMessageTypeDone, messages.DoneEventData{
			SessionId: r.context.GetSessionId(),
		})
		r.messageMiddleware.ClearSessionMessages(r.context.GetSessionId())
		r.state = enums.WorkflowStateFinished
		r.workflowContextManager.SaveContext(r.context)
	}()

	current := PeekStack(stacks)

	// 获取入口智能体上下文
	agentNameToLoad := agentName
	if current != nil {
		agentNameToLoad = current.Message.Agent
	}
	agentContext, err := r.context.LoadAgentContext(agentNameToLoad)
	if err != nil {
		return fmt.Errorf("加载智能体上下文失败: %w", err)
	}

	// 处理命令消息
	if session.GetNewMessage() != "" {
		isCommand, err := r.handleCommandMessage(session.GetNewMessage(), agentContext)
		if err != nil {
			return err
		}
		if isCommand {
			return nil
		}
	}

	// 如果执行堆栈为空，则创建初始堆栈
	if len(*stacks) == 0 {
		messages.PushToWorkflowStackMessage(stacks, enums.WorkflowActionRunUser,
			messages.WorkflowStackMessage{
				Agent:          agentName,
				FromStackIndex: 0,
				Message:        session.GetNewMessage(),
			},
		)
		newUserMessage := messages.NewUserMessage(session.GetNewMessage(), agentContext.GetAgent().Name, session.GetDocuments())
		agentContext.AppendMessage(newUserMessage)
		// 发送用户消息到消息通道
		r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeUserMessage, newUserMessage)
	} else if current != nil && current.Action == enums.WorkflowActionRunAskUser {
		r.handleStackForFunctionCall(*current, r.context, session.GetNewMessage())
		agentContext.AppendMessage(messages.NewUserAnswer(session.GetNewMessage()))
		r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeUserAnswer, messages.UserAnswerEventData{
			AgentName:  agentContext.GetAgent().Name,
			UserAnswer: session.GetNewMessage(),
		})
	}

	// 启动或恢复消息池
	r.messageMiddleware.StartSession(r.context.GetSessionId())

	// 尝试创建新的标题
	if r.context.GetTitle() == "" && session.GetNewMessage() != "" {
		title := r.createTitleHandle(session.GetNewMessage(), agentContext)
		r.context.SetTitle(title)
	}

	// 执行总体循环
	for r.state == enums.WorkflowStateRunning && len(*stacks) > 0 {
		current = PeekStack(stacks)
		agentNameToLoad = current.Message.Agent
		agentContext, err = r.context.LoadAgentContext(agentNameToLoad)
		if err != nil {
			return fmt.Errorf("智能体 %s 不存在", agentNameToLoad)
		}

		// 运行智能体
		r.runAgent(stacks, *current, agentContext)
		current = PeekStack(stacks)
		// 如果需要询问用户则先退出
		if current != nil && current.Action == enums.WorkflowActionRunAskUser {
			r.handleAskForUserMessage(current.Message, agentContext)
			break
		}
	}
	return nil
}

// handleCommandMessage 处理命令消息
func (r *Runner) handleCommandMessage(userMessage string, agentContext interfaces.IAgentBuildMessageContext) (bool, error) {
	if r.commandMessageHandle == nil {
		return false, nil
	}
	isHandled, err := r.commandMessageHandle.OnInputCommandMessage(userMessage, agentContext)
	if err != nil {
		r.logger.Error("[Runner] 处理用户命令消息时出错", err)
		r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeError, messages.ErrorEventData{
			Error:     fmt.Sprintf("处理用户命令消息时出错: %s", err.Error()),
			AgentName: agentContext.GetAgent().Name,
		})
		return true, nil
	}
	return isHandled, nil
}

// createTitleHandle 创建标题
func (r *Runner) createTitleHandle(userMessage string, agentContext interfaces.IAgentBuildMessageContext) string {
	if r.config.GetChatSettings().ShowThinking {
		// 使用 LLM 创建标题
		title, err := r.createTitleByLLM(userMessage, agentContext)
		if err == nil && title != "" {
			return title
		}
	}
	// 简单截断作为后备方案
	runes := []rune(userMessage)
	if len(runes) > 10 {
		return string(runes[:10]) + "..."
	}
	return userMessage
}

// createTitleByLLM 使用 LLM 创建标题
func (r *Runner) createTitleByLLM(userMessage string, agentContext interfaces.IAgentBuildMessageContext) (string, error) {
	if r.model == nil {
		return "", fmt.Errorf("模型未初始化")
	}

	// 创建临时上下文
	tmpContext := agentContext.ForkContext()
	tmpContext.SetAgent(&messages.Agent{
		Name:         "TitleCreator",
		Describe:     "标题创建助手",
		SystemPrompt: "# 请为以下用户消息创建一个简短的标题，要求能概括消息的主要内容，且不超过10个字:\n\n## 注意\n1. 只需要返回标题文本，不要任何解释说明。除了标题任何多余的字符都不需要.",
		IsEnabled:    boolPtr(true),
		Temperature:  float64Ptr(1),
	})
	tmpContext.AppendMessage(messages.NewUserMessage(userMessage, "TitleCreator", nil))

	res, err := r.model.Chat(tmpContext)
	if err != nil {
		return "", err
	}

	return res.Content, nil
}

// runAgent 运行智能体
func (r *Runner) runAgent(stacks *[]messages.IWorkflowStack, stack messages.IWorkflowStack, agentContext interfaces.IAgentBuildMessageContext) string {
	var agentAnswerMessage string

	func() {
		defer func() {
			stack.IsStart = true
		}()

		agentContext.GetCurrentRunStackIndex()

		// 如果不是单纯的回复消息，并且不是工具调用的回复
		if (stack.Action == enums.WorkflowActionRunUser || stack.Action == enums.WorkflowActionRunAgent) && !stack.IsStart {
			workflowMessage := stack.Message
			var newUserMessage string
			var fromAgent string

			switch stack.Action {
			case enums.WorkflowActionRunUser:
				newUserMessage = workflowMessage.Message
			case enums.WorkflowActionRunAgent:
				newUserMessage = workflowMessage.Message
				fromAgent = workflowMessage.FromAgent
			}

			if stack.Action == enums.WorkflowActionRunAgent && fromAgent != "" {
				askAgentMessage := messages.NewAskAgentMessage(newUserMessage, fromAgent, agentContext.GetAgent().Name)
				agentContext.AppendMessage(askAgentMessage)
				r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeAskAgentMessage, messages.AskAgentMessageEventData{
					Message: askAgentMessage,
				})
			}
		}

		loopCount := 0
		for r.state != enums.WorkflowStateTerminated {
			loopCount++
			r.logger.Debug(fmt.Sprintf("[Runner] 开始第 %d 次对话循环", loopCount))

			assistant, err := r.model.Chat(agentContext)
			if err != nil {
				r.logger.Error("[Runner] 模型调用出错 %s", err)
				agentContext.AppendErrorMessage(fmt.Sprintf("处理用户消息时出错: %s", err.Error()))
				r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeError, messages.ErrorEventData{
					Error:     err.Error(),
					AgentName: agentContext.GetAgent().Name,
				})
				agentAnswerMessage = fmt.Sprintf("处理用户消息时出错: %s", err.Error())
				return
			}

			agentContext.AppendMessage(assistant)

			// 判断是否还有工具调用
			hasToolCalls := r.callFunctions(*stacks, agentContext, assistant)

			// 发送工具调用完成消息到消息通道
			r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeOnceDone, messages.OnceDoneEventData{
				AgentName: agentContext.GetAgent().Name,
			})

			// 归档上下文为记忆
			if r.agentMemorySystem != nil {
				r.agentMemorySystem.ArchiveMemory(agentContext)
			}

			// 如果没有工具调用，结束对话循环
			if !hasToolCalls {
				break
			}

			// 如果出现不是当前堆栈的动作，则先退出当前的执行堆栈
			if len(*stacks) > 0 {
				top := PeekStack(stacks)
				if top.Index != stack.Index {
					break
				}
			}
		}

		msgs := agentContext.GetMessages()
		if len(msgs) > 0 {
			agentAnswerMessage = msgs[len(msgs)-1].Content
		}
	}()

	// 重新查看当前的执行堆栈
	if len(*stacks) > 0 {
		current := PeekStack(stacks)
		if current.Index == stack.Index && (agentContext.GetAgent() == nil || !agentContext.GetAgent().IsFake) {
			r.handleStackForFunctionCall(*current, r.context, agentAnswerMessage)
			PopStack(stacks)
		}
	}

	return agentAnswerMessage
}

// handleStackForFunctionCall 处理执行堆栈中的函数调用结果
func (r *Runner) handleStackForFunctionCall(stack messages.IWorkflowStack, context interfaces.IUserWorkflowSessionContext, resultMessage string) {
	var optionAgent string
	var functionCallId string

	switch stack.Action {
	case enums.WorkflowActionRunAgent:
		optionAgent = stack.Message.FromAgent
		functionCallId = stack.Message.FunctionCallId
	case enums.WorkflowActionRunAskUser:
		optionAgent = stack.Message.Agent
		functionCallId = stack.Message.FunctionCallId
	case enums.WorkflowActionRunUser:
		optionAgent = stack.Message.Agent
	default:
		optionAgent = stack.Message.FromAgent
		if optionAgent == "" {
			optionAgent = stack.Message.Agent
		}
		functionCallId = stack.Message.FunctionCallId
	}

	if optionAgent == "" {
		return
	}

	fromAgentContext, err := context.LoadAgentContext(optionAgent)
	if err != nil {
		if r.logger != nil {
			r.logger.Error(fmt.Sprintf("[Runner] 智能体 %s 不存在", optionAgent), err)
		}
		return
	}

	if functionCallId != "" {
		functionCallResult := fromAgentContext.FindToolResultMessage(functionCallId)
		if functionCallResult != nil {
			functionCallResult.Content = resultMessage
		}
	}
}

// callFunctions 调用函数 执行工具调用
func (r *Runner) callFunctions(stacks []messages.IWorkflowStack, agentContext interfaces.IAgentBuildMessageContext, assistant messages.BaseMessage) bool {
	if len(assistant.ToolCalls) == 0 {
		return false
	}

	if r.logger != nil {
		r.logger.Debug(fmt.Sprintf("[Runner] 开始执行工具调用，工具数量: %d", len(assistant.ToolCalls)))
	}

	for _, toolCall := range assistant.ToolCalls {
		r.callFunction(stacks, agentContext, toolCall)
	}

	return true
}

// callFunction 调用单个工具函数
func (r *Runner) callFunction(stacks []messages.IWorkflowStack, agentContext interfaces.IAgentBuildMessageContext, toolCall messages.CallFunction) {
	// 解析工具参数
	var args map[string]interface{}
	if err := json.Unmarshal([]byte(toolCall.Arguments), &args); err != nil {
		args = make(map[string]interface{})
	}

	// 推送"调用前"事件
	r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeToolCallBefore, messages.ToolCallBeforeEventData{
		ToolName:  toolCall.Name,
		AgentName: agentContext.GetAgent().Name,
		Args:      truncateValue(args, r.config.GetChatSettings().ToolCallEventMaxChars),
	})

	// 调用工具
	if r.logger != nil {
		r.logger.Debug(fmt.Sprintf("[Runner] 开始调用工具: %s", toolCall.Name))
	}

	toolResult, err := agentContext.CallTool(&stacks, toolCall.Name, toolCall.Id, args)
	if err != nil {
		// 工具调用失败
		if agentContext.GetToolUsage() != nil {
			agentContext.GetToolUsage().AddFail(toolCall.Name)
		}
		errorMessage := err.Error()
		if r.logger != nil {
			r.logger.Error(fmt.Sprintf("[Runner] 工具 %s 执行失败: %s", toolCall.Name, errorMessage), err)
		}

		// 推送"失败"事件
		r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeToolCallFailed, messages.ToolCallFailedEventData{
			ToolName:  toolCall.Name,
			AgentName: agentContext.GetAgent().Name,
			Error:     truncateValue(errorMessage, r.config.GetChatSettings().ToolCallEventMaxChars),
		})

		// 创建错误消息
		toolMessage := messages.NewToolResultMessage(toolCall.Id, "Error: "+errorMessage, false)
		agentContext.AppendMessage(toolMessage)
		agentContext.AppendErrorMessage(fmt.Sprintf("工具 %s 执行失败: %s", toolCall.Name, errorMessage))
		return
	}

	// 工具调用成功
	if agentContext.GetToolUsage() != nil {
		agentContext.GetToolUsage().AddSuccess(toolCall.Name)
	}
	if r.logger != nil {
		r.logger.Debug(fmt.Sprintf("[Runner] 工具调用成功，结果: %s", utils.TruncateText(toolResult, 100)))
	}

	// 推送"成功"事件
	r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeToolCallSuccess, messages.ToolCallSuccessEventData{
		ToolName:  toolCall.Name,
		AgentName: agentContext.GetAgent().Name,
		Result:    truncateValue(toolResult, r.config.GetChatSettings().ToolCallEventMaxChars),
	})

	// 创建工具结果消息
	toolMessage := messages.NewToolResultMessage(toolCall.Id, toolResult, true)
	agentContext.AppendMessage(toolMessage)
}

// handleAskForUserMessage 处理询问用户的消息
func (r *Runner) handleAskForUserMessage(ask messages.WorkflowStackMessage, agentContext interfaces.IAgentBuildMessageContext) {
	askMessageContent := ask.AskMessage + "\n\n"
	if len(ask.Items) > 0 {
		for _, item := range ask.Items {
			askMessageContent += item + "\n\n"
		}
	}

	askUserMessage := messages.NewAskUserMessage(askMessageContent, agentContext.GetAgent().Name)
	agentContext.AppendMessage(askUserMessage)
	r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeAskUserMessage, ask)
}

func boolPtr(b bool) *bool          { return &b }
func float64Ptr(f float64) *float64 { return &f }

// truncateValue 截断任意值
func truncateValue(value interface{}, maxChars int) string {
	data, err := json.Marshal(value)
	if err != nil {
		return fmt.Sprintf("%v", value)
	}
	s := string(data)
	if len(s) <= maxChars {
		return s
	}
	return s[:maxChars] + "..."
}
