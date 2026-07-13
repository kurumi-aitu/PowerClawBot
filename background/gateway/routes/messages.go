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
					"error":   "用户未认证",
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
					"error":   "获取历史会话失败",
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
					"error":   "限制数量必须在 1 到 200 之间",
				})
				return
			}

			// 标记是否明确传入了 offset 参数
			offsetProvided := c.Query("offset") != ""
			offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))
			if offset < 0 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "偏移量必须是非负整数",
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
				// 会话不存在，返回错误
				errMsg := "会话不存在"
				if getErr != nil {
					errMsg = getErr.Error()
				}
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   errMsg,
				})
				return
			}

			// 从所有 agent 上下文中提取消息
			allMessages, agents := utils.ConvertMessagesToHistory(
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

			if !offsetProvided && beforeTimestamp == nil {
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

		// 根据 sessionId 获取会话的工作目录
		// GET /api/messages/:sessionId/workspace
		messageRouter.GET("/:sessionId/workspace", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Param("sessionId")

			contextManager := serverids.GetWorkflowPromptContextManager()
			sessionContext, getErr := contextManager.GetContext(sessionId)
			if getErr != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "会话不存在",
				})
				return
			}

			workspaceDir := sessionContext.GetWorkspaceDir()

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"workspaceDir": workspaceDir,
				},
			})
		})

		// 获取会话概览数据
		// GET /api/messages/:sessionId/overview
		messageRouter.GET("/:sessionId/overview", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Param("sessionId")

			contextManager := serverids.GetWorkflowPromptContextManager()
			sessionContext, getErr := contextManager.GetContext(sessionId)
			if getErr != nil || sessionContext == nil {
				if logger != nil {
					logger.Debug("[MessagesRoute] No context found for session:", sessionId)
				}
				c.JSON(http.StatusOK, gin.H{
					"success": true,
					"data":    nil,
					"message": "没有活跃的会话",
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
				agentData["tokensUsage"] = agentCtx.GetTokensUsage()

				agentData["startTime"] = agentCtx.GetStartTime()
				agentData["messagesCount"] = len(agentCtx.GetMessages())
				agentData["toolUsage"] = agentCtx.GetToolUsage()
				agentData["skillUsage"] = agentCtx.GetSkillUsage()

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

		// 根据过滤条件获取工具调用消息
		// GET /api/messages/:sessionId/tool-calls?toolName=xxx&isLike=true&pageSize=20&pageIndex=0
		messageRouter.GET("/:sessionId/tool-calls", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Param("sessionId")
			// 解析查询参数
			toolName := c.Query("toolName")
			isLike := c.DefaultQuery("isLike", "true") == "true"
			pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
			pageIndex, _ := strconv.Atoi(c.DefaultQuery("pageIndex", "0"))

			if pageSize < 1 || pageSize > 100 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "pageSize 必须在 1 到 100 之间",
				})
				return
			}
			if pageIndex < 0 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "pageIndex 必须是非负整数",
				})
				return
			}

			contextManager := serverids.GetWorkflowPromptContextManager()
			config := serverids.GetPowerClawConfig()
			toolCallMaxChars := config.GetChatSettings().ToolCallEventMaxChars

			// 获取会话上下文
			sessionContext, getErr := contextManager.GetContext(sessionId)
			if getErr != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "会话不存在",
				})
				return
			}

			// 从所有 agent 上下文中提取消息
			allMessages, _ := utils.ConvertMessagesToHistory(
				sessionContext.GetAgentContexts(),
				toolCallMaxChars,
			)

			// 按时间戳升序排序
			sort.Slice(allMessages, func(i, j int) bool {
				return allMessages[i].Timestamp < allMessages[j].Timestamp
			})

			// 筛选工具调用分组
			groups := utils.FilterToolCallGroups(allMessages, sessionId, toolName, isLike)

			// 计算分页
			total := len(groups)
			startIndex := pageIndex * pageSize
			endIndex := startIndex + pageSize

			if startIndex > total {
				startIndex = total
			}
			if endIndex > total {
				endIndex = total
			}

			paginatedGroups := groups[startIndex:endIndex]
			hasMore := endIndex < total

			logger.Info("[MessagesRoute] Filtered tool calls: sessionId=%s, total=%d, pageIndex=%d, pageSize=%d, returned=%d", sessionId, total, pageIndex, pageSize, len(paginatedGroups))

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"groups": paginatedGroups,
					"pagination": gin.H{
						"total":     total,
						"pageSize":  pageSize,
						"pageIndex": pageIndex,
						"hasMore":   hasMore,
					},
				},
			})
		})

		// 删除指定会话中的某条消息
		// DELETE /api/messages/:sessionId/:messageId?agentName=xxx
		messageRouter.DELETE("/:sessionId/:messageId", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Param("sessionId")
			messageId := c.Param("messageId")
			agentName := c.Query("agentName")

			if agentName == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "agentName 参数不能为空",
				})
				return
			}

			contextManager := serverids.GetWorkflowPromptContextManager()
			sessionContext, getErr := contextManager.GetContext(sessionId)
			if getErr != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "会话不存在",
				})
				return
			}

			// 在指定 agent 上下文中删除该消息
			var targetAgentContext interfaces.IAgentBuildMessageContext
			agentContexts := sessionContext.GetAgentContexts()
			for _, agentCtx := range agentContexts {
				agent := agentCtx.GetAgent()
				if agent != nil && agent.Name == agentName {
					targetAgentContext = agentCtx
					break
				}
			}

			if targetAgentContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "智能体不存在: " + agentName,
				})
				return
			}

			// 通过接口方法删除消息
			if err := targetAgentContext.DeleteMessage(messageId); err != nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "消息不存在",
				})
				return
			}

			logger.Info("[MessagesRoute] Deleted message from agent:", agentName, "messageId:", messageId, "session:", sessionId)

			// 保存更新后的上下文
			saveErr := contextManager.SaveAgentContext(targetAgentContext)
			if saveErr != nil {
				logger.Error("[MessagesRoute] Failed to save context after deleting message:", saveErr)
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存上下文失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "消息删除成功",
				"data": gin.H{
					"messageId": messageId,
				},
			})
		})

	}
}
