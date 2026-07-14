package utils

import (
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"power-claw-bot/common/utils"
	"power-claw-bot/gateway/data"
	"strings"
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

		// 处理参数（toolCallMaxChars 为 0 时不截断）
		args := toolCall.Arguments
		if toolCallMaxChars > 0 {
			args = utils.TruncateText(args, toolCallMaxChars)
		}

		// 处理结果（toolCallMaxChars 为 0 时不截断）
		result := toolResult.Content
		if toolCallMaxChars > 0 {
			result = utils.TruncateText(result, toolCallMaxChars)
		}

		toolCallItem := data.ToolCall{
			ToolName: toolCall.Name,
			Args:     args,
			Status:   "success",
			Result:   result,
			Error:    result,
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

// ToolCallGroup 工具调用分组（用户消息 + 工具调用消息）
type ToolCallGroup struct {
	// 用户消息
	UserMessage data.HistoryMessage `json:"userMessage"`
	// 工具调用信息列表（精简版）
	ToolCalls []ToolCallInfo `json:"toolCalls"`
	// 智能体名称
	Agent string `json:"agent"`
	// 会话ID
	SessionId string `json:"sessionId"`
}

// ToolCallInfo 工具调用精简信息
type ToolCallInfo struct {
	// 工具调用ID
	Id string `json:"id"`
	// 工具名称
	ToolName string `json:"toolName"`
	// 工具参数
	Args string `json:"args"`
	// 执行结果
	Result string `json:"result,omitempty"`
	// 是否成功
	Success bool `json:"success"`
	// 时间戳
	Timestamp int64 `json:"timestamp"`
}

// ContainsIgnoreCase 忽略大小写的字符串包含检查
func ContainsIgnoreCase(s, substr string) bool {
	return strings.Contains(strings.ToLower(s), strings.ToLower(substr))
}

// FilterToolCallGroups 从消息列表中筛选工具调用分组
// 根据 toolNames（支持多个）和 isLike 过滤，返回 [userMessage, toolCalls...] 的分组列表
func FilterToolCallGroups(
	allMessages []data.HistoryMessage,
	sessionId string,
	toolNames []string,
	isLike bool,
) []ToolCallGroup {
	var groups []ToolCallGroup

	for i := 0; i < len(allMessages); i++ {
		msg := allMessages[i]

		// 找到用户消息
		if msg.Role != enums.MessageRoleUser {
			continue
		}

		userMsg := msg
		var toolCalls []ToolCallInfo

		// 向后查找工具调用消息（assistant 消息且包含 toolCalls）
		for j := i + 1; j < len(allMessages); j++ {
			nextMsg := allMessages[j]

			// 遇到下一个用户消息，停止查找
			if nextMsg.Role == enums.MessageRoleUser {
				break
			}

			// 检查是否是包含工具调用的 assistant 消息
			if nextMsg.Role == enums.MessageRoleAssistant && len(nextMsg.ToolCalls) > 0 {
				for _, tc := range nextMsg.ToolCalls {
					// 根据 toolNames 过滤
					if len(toolNames) > 0 {
						matched := false
						for _, toolName := range toolNames {
							if isLike {
								if ContainsIgnoreCase(tc.ToolName, toolName) {
									matched = true
									break
								}
							} else {
								if tc.ToolName == toolName {
									matched = true
									break
								}
							}
						}
						if !matched {
							continue
						}
					}

					// 添加精简的工具调用信息
					toolCalls = append(toolCalls, ToolCallInfo{
						Id:        nextMsg.Id + "-" + tc.ToolName,
						ToolName:  tc.ToolName,
						Args:      tc.Args,
						Result:    tc.Result,
						Success:   tc.Status == "success",
						Timestamp: nextMsg.Timestamp,
					})
				}
			}
		}

		// 如果找到了工具调用，添加到分组
		if len(toolCalls) > 0 {
			groups = append(groups, ToolCallGroup{
				UserMessage: userMsg,
				ToolCalls:   toolCalls,
				Agent:       userMsg.Agent,
				SessionId:   sessionId,
			})
		}
	}

	return groups
}
