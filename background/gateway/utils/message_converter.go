package utils

import (
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"power-claw-bot/common/utils"
	"power-claw-bot/gateway/data"
)

// handleAssistantMessageToolCall 处理消息的工具调用
func handleAssistantMessageToolCall(assistant messages.BaseMessage, historyMessage *data.HistoryMessage, toolCallMaxChars int) {
	if assistant.Role != enums.MessageRoleAssistant || len(assistant.ToolCalls) == 0 || assistant.ToolCalls == nil {
		return
	}

	for _, toolCall := range assistant.ToolCalls {
		toolResult := assistant.FindToolResultByTooCall(toolCall)
		if toolResult == nil {
			continue
		}
		toolCallItem := data.ToolCall{
			ToolName: toolCall.Name,
			Args:     utils.TruncateText(toolCall.Arguments, toolCallMaxChars),
			Status:   "success",
			Result:   toolResult.Content,
			Error:    toolResult.Content,
		}

		if toolResult.Success {
			toolCallItem.Status = "success"
		} else {
			toolCallItem.Status = "failed"
		}

		historyMessage.ToolCalls = append(historyMessage.ToolCalls, toolCallItem)
	}
}

// mergeConsecutiveAssistantMessages 合并连续的 assistant 消息（content 为空的消息会合并到第一条）
func mergeConsecutiveAssistantMessages(
	contextMessages []messages.BaseMessage,
	currentIndex int,
	agentName string,
	toolCallMaxChars int,
) (data.HistoryMessage, int) {
	msg := contextMessages[currentIndex]

	// 创建第一条 assistant 消息
	historyMsg := data.HistoryMessage{
		Id:            msg.Id,
		Role:          msg.Role,
		Content:       msg.Content,
		ReasonContent: msg.ReasonContent,
		Agent:         agentName,
		Timestamp:     msg.Timestamp,
		ToolCalls:     []data.ToolCall{},
	}

	// 处理工具调用
	handleAssistantMessageToolCall(msg, &historyMsg, toolCallMaxChars)

	// 检查后续连续的 assistant 消息，如果 content 为空则合并
	j := currentIndex + 1
	for ; j < len(contextMessages); j++ {
		nextMsg := contextMessages[j]

		// 如果后续消息有 content，停止合并（新的一轮对话）
		if nextMsg.Role != enums.MessageRoleAssistant || nextMsg.Content != "" {
			break
		}

		// 合并思考内容
		if nextMsg.ReasonContent != "" {
			if historyMsg.ReasonContent == "" {
				historyMsg.ReasonContent = nextMsg.ReasonContent
			} else {
				historyMsg.ReasonContent += "\n" + nextMsg.ReasonContent
			}
		}

		// 处理工具调用
		handleAssistantMessageToolCall(nextMsg, &historyMsg, toolCallMaxChars)
	}

	// 更新循环索引到最后一个合并的 assistant 消息
	newIndex := j - 1

	return historyMsg, newIndex
}

// ConvertMessagesToHistory 将智能体上下文消息转换为历史消息格式
func ConvertMessagesToHistory(
	agentContexts []interfaces.IAgentBuildMessageContext,
	toolCallMaxChars int,
) ([]data.HistoryMessage, []data.AgentInfo) {
	allMessages := make([]data.HistoryMessage, 0)
	agents := make([]data.AgentInfo, 0)

	for _, agentContext := range agentContexts {
		agent := agentContext.GetAgent()

		agents = append(agents, data.AgentInfo{
			Agent:  *agent,
			Tokens: agentContext.GetTokens(),
		})

		contextMessages := agentContext.GetMessages()

		for i := 0; i < len(contextMessages); i++ {
			msg := contextMessages[i]
			role := msg.Role
			content := msg.Content

			switch role {
			case enums.MessageRoleAssistant:
				// 合并连续的 assistant 消息
				historyMsg, newIndex := mergeConsecutiveAssistantMessages(contextMessages, i, agent.Name, toolCallMaxChars)
				historyMsg.Timestamp = msg.Timestamp
				i = newIndex
				allMessages = append(allMessages, historyMsg)

			case enums.MessageRoleAskAgent:
				allMessages = append(allMessages, data.HistoryMessage{
					Id:        msg.Id,
					Role:      role,
					Content:   content,
					Timestamp: msg.Timestamp,
					Agent:     agent.Name,
					FromAgent: msg.FromAgent,
					ToAgent:   msg.ToAgent,
				})

			case enums.MessageRoleAskUser:
				// 处理询问用户消息
				allMessages = append(allMessages, data.HistoryMessage{
					Id:        msg.Id,
					Role:      role,
					Content:   content,
					Timestamp: msg.Timestamp,
					Agent:     agent.Name,
				})

			case enums.MessageRoleUser:
				// 处理用户消息 - 使用 IMessage 接口获取文档
				documents := msg.Documents
				docs := make([]messages.DocumentInfo, 0)
				if len(documents) > 0 {
					for _, doc := range documents {
						docs = append(docs, messages.DocumentInfo{
							FileName:  doc.FileName,
							LocalPath: doc.LocalPath,
							Url:       doc.Url,
						})
					}
				}

				allMessages = append(allMessages, data.HistoryMessage{
					Id:        msg.Id,
					Role:      role,
					Content:   content,
					Timestamp: msg.Timestamp,
					Agent:     agent.Name,
					Documents: docs,
				})

			default:
				// 处理其他类型的消息
				allMessages = append(allMessages, data.HistoryMessage{
					Id:        msg.Id,
					Role:      role,
					Content:   content,
					Timestamp: msg.Timestamp,
					Agent:     agent.Name,
				})
			}
		}
	}

	return allMessages, agents
}
