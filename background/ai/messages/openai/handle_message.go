package openaiMessages

import (
	"encoding/base64"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"strings"
	"time"

	openai "github.com/sashabaranov/go-openai"
)

// BuildSystemPrompt 构建系统提示
func BuildSystemPrompt(
	agentContext interfaces.IAgentBuildMessageContext,
	agentManager interfaces.IAgentManager,
	skillManager interfaces.ISkillManager,
	cfg interfaces.IPowerClawConfig,
	agentMemorySystem interfaces.IAgentMemorySystem,
) (string, error) {
	agent := agentContext.GetAgent()
	if agent == nil {
		return "", fmt.Errorf("智能体为空")
	}

	// 如果是临时智能体，直接返回系统提示
	if agent.IsFake {
		return agent.SystemPrompt, nil
	}
	// 获取子智能体列表
	agents := agentManager.GetSubAgents(*agent)
	// 获取技能列表
	skills := skillManager.GetSkillsForAgent(*agent)

	var sb strings.Builder

	// 关键信息
	sb.WriteString("# 关键信息\n")
	sb.WriteString(fmt.Sprintf("- **当前运行系统**:%s\n", cfg.GetSystemRuntimeInfo().Platform))
	sb.WriteString(fmt.Sprintf("- **默认用户工作目录**:%s\n", agentContext.GetUserSessionContext().GetWorkspaceDir()))
	sb.WriteString(fmt.Sprintf("- **用户默认名称**:%s\n", agentContext.GetUserSessionContext().GetUsername()))
	sb.WriteString(fmt.Sprintf("- **当前会话ID**:%s\n", agentContext.GetUserSessionContext().GetSessionId()))

	// 笔记工具
	sb.WriteString("\n# 笔记工具\n")
	sb.WriteString("- 根据角色定义随时记录适当的内容到笔记中使用工具 -`saveNoteBook`.\n")
	sb.WriteString("- 可以使用工具 `readNodeBookIndexContent` 来读取当前智能体临时笔记索引内容.\n")
	sb.WriteString("- 可以使用工具 `readNoteBook` 来读取笔记内容.\n")

	// 记忆工具
	sb.WriteString("\n# 记忆工具\n")
	sb.WriteString("- 遇到关于用户的一些实事性问题必须根据 `readFactMemory` 来查询用户长期记忆.\n")
	sb.WriteString("- 可以使用工具 `saveFactMemory` 来保存用户长期事实记忆.\n")

	// 子智能体列表
	if len(agents) > 0 {
		sb.WriteString("\n## 可派遣的子智能体列表\n")
		sb.WriteString("| 智能体名称 | 能力描述 |\n")
		sb.WriteString("| --- | --- |\n")
		for _, a := range agents {
			sb.WriteString(fmt.Sprintf("| %s | %s |\n", a.Name, a.Describe))
		}
	}

	// 技能列表
	if len(skills) > 0 {
		sb.WriteString("\n## 技能列表\n")
		sb.WriteString("| 技能名称 | 能力描述 |\n")
		sb.WriteString("| --- | --- |\n")
		for _, s := range skills {
			sb.WriteString(fmt.Sprintf("| %s | %s |\n", s.Name, s.Describe))
		}
	}

	sb.WriteString("\n")
	sb.WriteString(agent.SystemPrompt)

	// 如果启用了加载本地智能体文档，尝试加载工作目录下的 agents.md 文件
	if agent.IsEnableLoadAgentDoc {
		workspaceDir := agentContext.GetUserSessionContext().GetWorkspaceDir()
		if workspaceDir != "" {
			agentDocContent, err := loadAgentDocIgnoreCase(workspaceDir)
			if err == nil && agentDocContent != "" {
				sb.WriteString("\n")
				sb.WriteString(agentDocContent)
			}
		}
	}

	return sb.String(), nil
}

// loadAgentDocIgnoreCase 在工作目录中查找 agents.md 文件（忽略大小写），并返回其内容
// 优先直接尝试最常见的路径，失败后再遍历目录查找
func loadAgentDocIgnoreCase(workspaceDir string) (string, error) {
	// 优先直接尝试小写路径（最常见情况）
	data, err := os.ReadFile(filepath.Join(workspaceDir, "agents.md"))
	if err == nil {
		return string(data), nil
	}

	// 尝试大写变体
	data, err = os.ReadFile(filepath.Join(workspaceDir, "AGENTS.md"))
	if err == nil {
		return string(data), nil
	}

	// 回退：遍历目录查找（处理其他大小写变体，如 Agents.md）
	entries, err := os.ReadDir(workspaceDir)
	if err != nil {
		return "", err
	}

	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		if strings.EqualFold(entry.Name(), "agents.md") {
			data, err := os.ReadFile(filepath.Join(workspaceDir, entry.Name()))
			if err != nil {
				return "", err
			}
			return string(data), nil
		}
	}

	return "", fmt.Errorf("未找到 agents.md 文件")
}

// BuildTools 构建工具列表
func BuildTools(context interfaces.IAgentBuildMessageContext, toolsManager interfaces.IToolsManager, stack *messages.IWorkflowStack) ([]openai.Tool, error) {
	agent := context.GetAgent()
	if agent == nil || agent.IsFake {
		return nil, nil
	}

	tools, err := toolsManager.GetToolsForAgent(*agent, stack)
	if err != nil {
		return nil, err
	}

	result := make([]openai.Tool, 0, len(tools))
	for _, tool := range tools {
		oaiTool := openai.Tool{
			Type: openai.ToolTypeFunction,
			Function: &openai.FunctionDefinition{
				Name:        tool.Name,
				Description: tool.Describe,
			},
		}

		// 处理参数
		if params, ok := tool.Params.([]messages.IParamInfo); ok {
			properties := make(map[string]interface{})
			required := make([]string, 0)
			for _, param := range params {
				prop := map[string]interface{}{
					"type":        param.Type,
					"description": param.Description,
				}
				if param.Default != nil {
					prop["default"] = param.Default
				}
				if len(param.Enum) > 0 {
					prop["enum"] = param.Enum
				}
				properties[param.Name] = prop
				if param.Required {
					required = append(required, param.Name)
				}
			}
			oaiTool.Function.Parameters = map[string]interface{}{
				"type":       "object",
				"properties": properties,
				"required":   required,
			}
		} else if params != nil {
			oaiTool.Function.Parameters = params
		}

		result = append(result, oaiTool)
	}

	return result, nil
}

// BuildMessages 构建消息列表
func BuildMessages(
	context interfaces.IAgentBuildMessageContext,
	stack *messages.IWorkflowStack,
	agentManager interfaces.IAgentManager,
	skillManager interfaces.ISkillManager,
	cfg interfaces.IPowerClawConfig,
	logger interfaces.ILogger,
	agentMemorySystem interfaces.IAgentMemorySystem,
) ([]openai.ChatCompletionMessage, error) {
	var messages []openai.ChatCompletionMessage

	// 系统提示
	systemPrompt, err := BuildSystemPrompt(context, agentManager, skillManager, cfg, agentMemorySystem)
	if err != nil {
		return nil, err
	}
	messages = append(messages, openai.ChatCompletionMessage{
		Role:    openai.ChatMessageRoleSystem,
		Content: systemPrompt,
	})

	// 获取图片处理策略配置
	imageStrategy := cfg.GetChatSettings().ImageStrategy
	imageRecentCount := cfg.GetChatSettings().ImageRecentCount
	if imageRecentCount == 0 {
		imageRecentCount = 3
	}

	// 找到所有用户消息的索引
	contextMessages := context.GetMessages()
	var userMessageIndices []int
	for i, m := range contextMessages {
		if m.Role == enums.MessageRoleUser {
			userMessageIndices = append(userMessageIndices, i)
		}
	}
	lastUserMessageIndex := -1
	if len(userMessageIndices) > 0 {
		lastUserMessageIndex = userMessageIndices[len(userMessageIndices)-1]
	}

	for i, msg := range contextMessages {
		role := msg.Role
		content := msg.Content

		switch role {
		case enums.MessageRoleUser, enums.MessageRoleAskAgent:
			// 处理用户消息中的图片
			if role == enums.MessageRoleUser {
				t := time.UnixMilli(msg.Timestamp)
				timeStr := t.Format("2006-01-02 15:04:05")
				messages = append(messages, openai.ChatCompletionMessage{
					Role:    openai.ChatMessageRoleUser,
					Content: fmt.Sprintf("当前时间 : %s", timeStr),
				})

				shouldIncludeImages := false
				switch imageStrategy {
				case "all":
					shouldIncludeImages = true
				case "latest-only":
					shouldIncludeImages = i == lastUserMessageIndex
				case "recent-n":
					userMsgPosition := -1
					for idx, ui := range userMessageIndices {
						if ui == i {
							userMsgPosition = idx
							break
						}
					}
					shouldIncludeImages = userMsgPosition >= len(userMessageIndices)-imageRecentCount
				}

				// 尝试从 BaseMessage 获取文档信息
				documents := msg.Documents
				if len(documents) > 0 {
					// 处理文档和图片
					var imageParts []openai.ChatMessagePart
					var docRefs []string
					imageCount := 0

					for _, doc := range documents {
						docPath := doc.LocalPath
						ext := strings.ToLower(filepath.Ext(docPath))
						mimeMap := map[string]string{
							".png":  "image/png",
							".jpg":  "image/jpeg",
							".jpeg": "image/jpeg",
							".gif":  "image/gif",
							".webp": "image/webp",
							".svg":  "image/svg+xml",
						}
						_, isImage := mimeMap[ext]

						if isImage {
							if shouldIncludeImages {
								// 包含完整图片
								mimeTypeStr, base64Data, err := readImageAsBase64(docPath)
								if err == nil {
									imageParts = append(imageParts, openai.ChatMessagePart{
										Type: "image_url",
										ImageURL: &openai.ChatMessageImageURL{
											URL: fmt.Sprintf("data:%s;base64,%s", mimeTypeStr, base64Data),
										},
									})
									if logger != nil {
										logger.Debug(fmt.Sprintf("[ModelAI] 包含图片: %s (%.2f KB)", doc.FileName, float64(len(base64Data))/1024))
									}
								} else {
									if logger != nil {
										logger.Warn(fmt.Sprintf("[ModelAI] 读取文件失败 %s: %v", docPath, err))
									}
								}
							} else {
								// 历史消息中的图片用文字描述代替，节省 token
								imageCount++
							}
						} else {
							// 对于非图片文件，使用 localPath
							docRefs = append(docRefs, fmt.Sprintf("[%s](%s)", doc.FileName, doc.LocalPath))
						}
					}

					var textParts []string
					if len(docRefs) > 0 {
						textParts = append(textParts, strings.Join(docRefs, "\n"))
					}
					// 如果图片被省略，添加提示
					if !shouldIncludeImages && imageCount > 0 {
						textParts = append(textParts, fmt.Sprintf("[历史消息包含 %d 张图片，已省略以节省token]", imageCount))
						if logger != nil {
							logger.Debug(fmt.Sprintf("[ModelAI] 省略 %d 张历史图片 (策略: %s)", imageCount, imageStrategy))
						}
					}
					if content != "" {
						textParts = append(textParts, content)
					}

					// 构建多模态消息
					if len(textParts) > 0 || len(imageParts) > 0 {
						var parts []openai.ChatMessagePart
						if len(textParts) > 0 {
							parts = append(parts, openai.ChatMessagePart{
								Type: "text",
								Text: strings.Join(textParts, "\n\n"),
							})
						}
						parts = append(parts, imageParts...)

						messages = append(messages, openai.ChatCompletionMessage{
							Role:         openai.ChatMessageRoleUser,
							Content:      "",
							MultiContent: parts,
						})
					} else {
						messages = append(messages, openai.ChatCompletionMessage{
							Role:    openai.ChatMessageRoleUser,
							Content: content,
						})
					}
				} else {
					// 没有文档，直接添加文本消息
					messages = append(messages, openai.ChatCompletionMessage{
						Role:    openai.ChatMessageRoleUser,
						Content: content,
					})
				}

				// // 尝试添加知识库
				if shouldIncludeImages && len(stack.Message.KnowledgeIds) > 0 {
					messages[len(messages)-1].Content = fmt.Sprintf("%s\n当前拥有如下知识库ID(注意：如果有引用的源文件必须保留源文件): %s", messages[len(messages)-1].Content, strings.Join(stack.Message.KnowledgeIds, "\n"))
				}
			} else {
				// 非用户消息，直接添加
				messages = append(messages, openai.ChatCompletionMessage{
					Role:    openai.ChatMessageRoleUser,
					Content: content,
				})
			}

		case enums.MessageRoleAssistant:
			oaiMsg := openai.ChatCompletionMessage{
				Role:    openai.ChatMessageRoleAssistant,
				Content: content,
			}

			// 处理推理内容
			reasonContent := msg.ReasonContent
			if reasonContent != "" {
				oaiMsg.ReasoningContent = reasonContent
			}

			// 处理工具调用
			toolCalls := msg.ToolCalls
			if len(toolCalls) > 0 {
				oaiMsg.ToolCalls = make([]openai.ToolCall, len(toolCalls))
				for j, tc := range toolCalls {
					oaiMsg.ToolCalls[j] = openai.ToolCall{
						ID:   tc.Id,
						Type: openai.ToolTypeFunction,
						Function: openai.FunctionCall{
							Name:      tc.Name,
							Arguments: tc.Arguments,
						},
					}
				}
			}

			messages = append(messages, oaiMsg)

			// 处理工具调用结果
			for _, toolResult := range msg.ToolResults {
				messages = append(messages, openai.ChatCompletionMessage{
					Role:       openai.ChatMessageRoleTool,
					Content:    toolResult.Content,
					ToolCallID: toolResult.CallId,
				})
			}
		}
	}

	// 插入技能消息到最后一条用户消息的上方
	messages = insertSkillMessageToUpUserMessage(messages, context.GetSkill())

	return messages, nil
}

// insertSkillMessageToUpUserMessage 插入技能消息到用户消息
// 插入技能的 prompt 消息到最后一条用户消息的上方
func insertSkillMessageToUpUserMessage(messages []openai.ChatCompletionMessage, skill *messages.Skill) []openai.ChatCompletionMessage {
	// 如果没有技能或者消息列表为空，直接返回
	if skill == nil || len(messages) == 0 {
		return messages
	}

	// 从后向前查找最后一条用户消息的索引
	lastUserMessageIndex := -1
	for i := len(messages) - 1; i >= 0; i-- {
		if messages[i].Role == openai.ChatMessageRoleUser {
			lastUserMessageIndex = i
			break
		}
	}

	// 如果没有找到用户消息，直接返回
	if lastUserMessageIndex == -1 {
		return messages
	}

	// 创建技能提示消息
	skillMessage := openai.ChatCompletionMessage{
		Role: openai.ChatMessageRoleUser,
		Content: fmt.Sprintf(`
当前消息为技能消息:
%s
**请根据以上技能消息来回答用户信息**
`, skill.Prompt),
	}

	// 在最后一条用户消息的前面插入技能消息
	messages = append(messages[:lastUserMessageIndex], append([]openai.ChatCompletionMessage{skillMessage}, messages[lastUserMessageIndex:]...)...)
	return messages
}

// readImageAsBase64 读取图片文件并转换为 base64
func readImageAsBase64(filePath string) (string, string, error) {
	ext := strings.ToLower(filepath.Ext(filePath))
	mimeMap := map[string]string{
		".png":  "image/png",
		".jpg":  "image/jpeg",
		".jpeg": "image/jpeg",
		".gif":  "image/gif",
		".webp": "image/webp",
		".svg":  "image/svg+xml",
	}
	mimeType, ok := mimeMap[ext]
	if !ok {
		return "", "", fmt.Errorf("不支持的图片格式: %s", ext)
	}

	data, err := os.ReadFile(filePath)
	if err != nil {
		return "", "", err
	}

	encoded := base64.StdEncoding.EncodeToString(data)
	return mimeType, encoded, nil
}
