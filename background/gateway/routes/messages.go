package routes

import (
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/data"
	"power-claw-bot/gateway/middleware"
	"power-claw-bot/gateway/utils"
	"sort"
	"strconv"

	"github.com/gin-gonic/gin"
)

// RegisterMessageRoutes 注册消息相关路由
func RegisterMessageRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	messageRouter := router.Group("/messages")
	{
		// 获取用户的会话历史列表
		// 注意：必须放在 /:sessionId 路由之前，否则 "history" 会被当作 sessionId 处理
		messageRouter.GET("/history/sessions", middleware.AuthenticateToken(), func(c *gin.Context) {
			contextManager := serverids.GetWorkflowPromptContextManager()

			// 从认证中间件获取用户名
			user := middleware.GetAuthUser(c)
			if user == nil || user.Username == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "User not authenticated",
				})
				return
			}

			// 获取用户的会话历史列表
			sessions, sessionsErr := contextManager.GetUserHistorySessions(user.Username)
			if sessionsErr != nil {
				if logger != nil {
					logger.Error("[MessagesRoute] Failed to get user history sessions:", sessionsErr)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to retrieve history sessions",
				})
				return
			}

			if logger != nil {
				logger.Debug("[MessagesRoute] Retrieved history sessions for user:", user.Username, "count:", len(sessions))
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    sessions,
			})
		})

		// 获取指定会话的历史消息 (RESTful风格)
		messageRouter.GET("/:sessionId", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Param("sessionId")

			// 解析查询参数
			limit, _ := strconv.Atoi(c.DefaultQuery("limit", "50"))
			if limit < 1 || limit > 200 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "Limit must be between 1 and 200",
				})
				return
			}

			offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))
			if offset < 0 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "Offset must be a non-negative integer",
				})
				return
			}

			var beforeTimestamp *int64
			if beforeStr := c.Query("beforeTimestamp"); beforeStr != "" {
				before, err := strconv.ParseInt(beforeStr, 10, 64)
				if err != nil || before < 0 {
					c.JSON(http.StatusBadRequest, gin.H{
						"success": false,
						"error":   "beforeTimestamp must be a non-negative integer",
					})
					return
				}
				beforeTimestamp = &before
			}
			// 获取上下文管理器
			contextManager := serverids.GetWorkflowPromptContextManager()
			// 获取配置
			config := serverids.GetPowerClawConfig()
			toolCallMaxChars := config.GetChatSettings().ToolCallEventMaxChars

			// 获取会话上下文
			sessionContext, getErr := contextManager.GetContext(sessionId)
			if getErr != nil || sessionContext == nil {
				// 会话不存在，返回空数据
				c.JSON(http.StatusOK, gin.H{
					"success": true,
					"data": data.MessagesResponse{
						Title:       "",
						AgentGroups: []string{},
						Messages:    []data.HistoryMessage{},
						Agents:      []data.Agent{},
						Pagination: data.Pagination{
							Total:   0,
							Limit:   limit,
							Offset:  offset,
							HasMore: false,
						},
					},
				})
				return
			}

			// 从所有 agent 上下文中提取消息
			allMessages, agentsMap := utils.ConvertMessagesToHistory(
				sessionContext.GetAgentContexts(),
				toolCallMaxChars,
			)

			// 按时间戳升序排序（最早的消息在前）
			sort.Slice(allMessages, func(i, j int) bool {
				return allMessages[i].Timestamp < allMessages[j].Timestamp
			})

			// 应用 beforeTimestamp 过滤（用于滚动加载更早的消息）
			if beforeTimestamp != nil {
				filteredMessages := make([]data.HistoryMessage, 0)
				for _, msg := range allMessages {
					if msg.Timestamp < *beforeTimestamp {
						filteredMessages = append(filteredMessages, msg)
					}
				}
				allMessages = filteredMessages
			}

			total := len(allMessages)

			// 如果没有指定 offset 和 beforeTimestamp，默认返回最新的消息
			var paginatedMessages []data.HistoryMessage
			var hasMore bool
			var actualOffset int

			if offset == 0 && beforeTimestamp == nil {
				// 默认情况：返回最新的 limit 条消息
				actualOffset = total - limit
				if actualOffset < 0 {
					actualOffset = 0
				}
				paginatedMessages = allMessages[actualOffset:]
				hasMore = actualOffset > 0 // 如果 offset > 0，说明还有更早的消息
			} else {
				// 明确指定了 offset 或使用 beforeTimestamp 滚动加载
				actualOffset = offset
				endIndex := offset + limit
				if endIndex > total {
					endIndex = total
				}
				paginatedMessages = allMessages[offset:endIndex]
				hasMore = total > offset+len(paginatedMessages)
			}

			// 将 agentsMap 转换为数组
			agents := make([]data.Agent, 0, len(agentsMap))
			for _, agent := range agentsMap {
				agents = append(agents, agent)
			}

			logger.Info("[MessagesRoute] Retrieved messages for session : %s， count: %d, total: %d, offset: %d, limit: %d", sessionId, len(paginatedMessages), total, actualOffset, limit)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": data.MessagesResponse{
					Title:       sessionContext.GetTitle(),
					AgentGroups: sessionContext.GetAgentGroups(),
					Messages:    paginatedMessages,
					Agents:      agents,
					Pagination: data.Pagination{
						Total:   total,
						Limit:   limit,
						Offset:  actualOffset,
						HasMore: hasMore,
					},
				},
			})
		})

		// 获取会话概览数据
		// GET /api/messages/:sessionId/overview
		messageRouter.GET("/:sessionId/overview", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Param("sessionId")

			contextManager := serverids.GetWorkflowPromptContextManager()
			if contextManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Context manager service not available",
				})
				return
			}

			sessionContext, getErr := contextManager.GetContext(sessionId)
			if getErr != nil || sessionContext == nil {
				if logger != nil {
					logger.Debug("[MessagesRoute] No context found for session:", sessionId)
				}
				c.JSON(http.StatusOK, gin.H{
					"success": true,
					"data":    nil,
					"message": "No active session",
				})
				return
			}

			// 构建会话概览数据
			usedModels := sessionContext.GetUsedModels()
			usedModelsArray := make([]map[string]interface{}, 0, len(usedModels))
			for modelId, usage := range usedModels {
				usedModelsArray = append(usedModelsArray, map[string]interface{}{
					"modelId": modelId,
					"tokensUsage": map[string]interface{}{
						"promptTokens":     usage.PromptTokens,
						"completionTokens": usage.CompletionTokens,
						"totalTokens":      usage.TotalTokens,
						"cacheTokens":      usage.CacheTokens,
					},
				})
			}

			agentContexts := sessionContext.GetAgentContexts()
			agentContextsData := make([]map[string]interface{}, 0, len(agentContexts))
			for _, agentCtx := range agentContexts {
				agentData := make(map[string]interface{})

				agent := agentCtx.GetAgent()
				if agent != nil {
					agentData["agent"] = map[string]interface{}{
						"name":     agent.Name,
						"describe": agent.Describe,
					}
				} else {
					agentData["agent"] = nil
				}

				agentData["tokens"] = agentCtx.GetTokens()

				if tokensUsage := agentCtx.GetTokensUsage(); tokensUsage != nil {
					agentData["tokensUsage"] = map[string]interface{}{
						"promptTokens":     tokensUsage.PromptTokens,
						"completionTokens": tokensUsage.CompletionTokens,
						"totalTokens":      tokensUsage.TotalTokens,
						"cacheTokens":      tokensUsage.CacheTokens,
					}
				}

				agentData["startTime"] = agentCtx.GetStartTime()
				agentData["messagesCount"] = len(agentCtx.GetMessages())

				if toolUsage := agentCtx.GetToolUsage(); toolUsage != nil {
					agentData["toolUsage"] = map[string]interface{}{
						"totals":  toolUsage.Totals,
						"success": toolUsage.Success,
						"fail":    toolUsage.Fail,
					}
				}

				if skillUsage := agentCtx.GetSkillUsage(); skillUsage != nil {
					agentData["skillUsage"] = map[string]interface{}{
						"totals":  skillUsage.Totals,
						"success": skillUsage.Success,
						"fail":    skillUsage.Fail,
					}
				}

				agentContextsData = append(agentContextsData, agentData)
			}

			overview := map[string]interface{}{
				"tokens":        sessionContext.GetTokens(),
				"startTime":     sessionContext.GetStartTime(),
				"usedModels":    usedModelsArray,
				"workspaceDir":  sessionContext.GetWorkspaceDir(),
				"agentContexts": agentContextsData,
			}

			if logger != nil {
				logger.Debug("[MessagesRoute] Session overview sent for:", sessionId)
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    overview,
			})
		})

		// 删除指定会话中的某条消息
		// DELETE /api/messages/:sessionId/:messageId
		messageRouter.DELETE("/:sessionId/:messageId", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Param("sessionId")
			messageId := c.Param("messageId")

			contextManager := serverids.GetWorkflowPromptContextManager()
			if contextManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Context manager service not available",
				})
				return
			}

			sessionContext, getErr := contextManager.GetContext(sessionId)
			if getErr != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Session not found",
				})
				return
			}

			// 在所有 agent 上下文中查找并删除该消息
			messageFound := false
			agentContexts := sessionContext.GetAgentContexts()
			for _, agentContext := range agentContexts {
				messages := agentContext.GetMessages()
				for i, msg := range messages {
					if msg.Id == messageId {
						// 删除消息
						messages = append(messages[:i], messages[i+1:]...)
						messageFound = true

						agentName := "unknown"
						if agent := agentContext.GetAgent(); agent != nil {
							agentName = agent.Name
						}

						if logger != nil {
							logger.Info("[MessagesRoute] Deleted message from agent:", agentName, "messageId:", messageId, "session:", sessionId)
						}
						break
					}
				}
				if messageFound {
					break
				}
			}

			if !messageFound {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Message not found",
				})
				return
			}

			// 保存更新后的上下文
			saveErr := contextManager.SaveContext(sessionContext)
			if saveErr != nil {
				if logger != nil {
					logger.Error("[MessagesRoute] Failed to save context after deleting message:", saveErr)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to save context",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "Message deleted successfully",
				"data": gin.H{
					"messageId": messageId,
				},
			})
		})
	}
}
