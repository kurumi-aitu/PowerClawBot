package utils

import (
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"power-claw-bot/common/utils"
	"power-claw-bot/gateway/data"
)

// mergeToolCallsWithResults 合并 assistant 的 toolCalls 与后续 tool_result 消息
func mergeToolCallsWithResults(
	toolCalls []messages.CallFunction,
	contextMessages []messages.BaseMessage,
	currentIndex int,
	toolCallMaxChars int,
) []data.ToolCall {
	toolCallsData := make([]data.ToolCall, 0, len(toolCalls))
	for _, tc := range toolCalls {
		// 查找对应的工具结果消息
		var resultContent string
		var resultSuccess bool
		found := false
		for j := currentIndex + 1; j < len(contextMessages); j++ {
			currentMsg := contextMessages[j]
			// 如果遇到用户消息，停止查找
			if currentMsg.Role == enums.MessageRoleUser {
				break
			}
			if currentMsg.Role == enums.MessageRoleToolResult {
				callID := currentMsg.CallId
				if callID == tc.Id {
					resultContent = currentMsg.Content
					resultSuccess = currentMsg.Success
					found = true
					break
				}
			}
		}

		status := "failed"
		var result *string
		var errMsg *string

		if found {
			if resultSuccess {
				status = "success"
				truncated := utils.TruncateText(resultContent, toolCallMaxChars)
				result = &truncated
			} else {
				status = "failed"
				truncated := utils.TruncateText(resultContent, toolCallMaxChars)
				errMsg = &truncated
			}
		}

		toolCallsData = append(toolCallsData, data.ToolCall{
			ToolName: tc.Name,
			Args:     utils.TruncateText(tc.Arguments, toolCallMaxChars),
			Status:   status,
			Result:   result,
			Error:    errMsg,
		})
	}
	return toolCallsData
}

// mergeConsecutiveAssistantMessages 合并连续的 assistant 消息（content 为空的消息会合并到第一条）
func mergeConsecutiveAssistantMessages(
	msg messages.BaseMessage,
	contextMessages []messages.BaseMessage,
	currentIndex int,
	agentName string,
	toolCallMaxChars int,
) (data.HistoryMessage, int) {
	// 创建第一条 assistant 消息
	historyMsg := data.HistoryMessage{
		Id:            msg.Id,
		Role:          msg.Role,
		Content:       msg.Content,
		ReasonContent: msg.ReasonContent,
		Agent:         agentName,
		Timestamp:     msg.Timestamp,
	}
	mergedToolCalls := make([]messages.CallFunction, 0)
	mergedToolCalls = append(mergedToolCalls, msg.ToolCalls...)
	mergedReasonContent := msg.ReasonContent

	// 检查后续连续的 assistant 消息，如果 content 为空则合并
	j := currentIndex + 1
	for ; j < len(contextMessages); j++ {
		nextMsg := contextMessages[j]

		if nextMsg.Role == enums.MessageRoleToolResult || nextMsg.Role == enums.MessageRoleError {
			continue
		}

		// 如果后续消息有 content，停止合并（新的一轮对话）
		if nextMsg.Role != enums.MessageRoleAssistant || nextMsg.Content != "" {
			break
		}

		// 合并思考内容
		if nextMsg.ReasonContent != "" {
			if mergedReasonContent == "" {
				mergedReasonContent = nextMsg.ReasonContent
			} else {
				mergedReasonContent += "\n" + nextMsg.ReasonContent
			}
		}

		// 合并工具调用
		mergedToolCalls = append(mergedToolCalls, nextMsg.ToolCalls...)
	}

	// 更新循环索引到最后一个合并的 assistant 消息
	newIndex := j - 1

	// 更新合并后的内容
	historyMsg.ReasonContent = mergedReasonContent

	// 如果有工具调用，合并 toolCalls 与后续 tool_result 消息
	if len(mergedToolCalls) > 0 {
		historyMsg.ToolCalls = mergeToolCallsWithResults(mergedToolCalls, contextMessages, currentIndex, toolCallMaxChars)
	}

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
				historyMsg, newIndex := mergeConsecutiveAssistantMessages(msg, contextMessages, i, agent.Name, toolCallMaxChars)
				historyMsg.Timestamp = msg.Timestamp
				i = newIndex
				allMessages = append(allMessages, historyMsg)

			case enums.MessageRoleToolResult:
				// tool_result 消息已合并到 assistant 消息中，跳过
				continue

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
