package routes

import (
	"fmt"
	"math/rand"
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/middleware"
	"time"

	"github.com/gin-gonic/gin"
)

// generateBoardId 生成看板ID
func generateBoardId() string {
	return fmt.Sprintf("ib_%d_%s", time.Now().UnixMilli(), randomString(7))
}

// randomString 生成指定长度的随机字符串
func randomString(n int) string {
	const letters = "abcdefghijklmnopqrstuvwxyz0123456789"
	b := make([]byte, n)
	for i := range b {
		b[i] = letters[rand.Intn(len(letters))]
	}
	return string(b)
}

// RegisterIssueRoutes 注册问题看板相关路由
func RegisterIssueRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	issueRouter := router.Group("/issues")
	{
		// ==================== 看板 CRUD ====================

		// 获取当前会话的所有问题看板
		// GET /api/issues/boards
		issueRouter.GET("/boards", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId is required",
				})
				return
			}

			contextManager := serverids.GetWorkflowPromptContextManager()

			sessionContext, err := contextManager.GetContext(sessionId)
			if err != nil || sessionContext == nil {
				c.JSON(http.StatusOK, gin.H{
					"success": true,
					"data":    []interface{}{},
				})
				return
			}

			boards := sessionContext.GetIssureBoards()
			result := make([]gin.H, 0, len(boards))
			for _, board := range boards {
				result = append(result, gin.H{
					"issueBoardId": board.IssueBoardId,
					"title":        board.Title,
					"describe":     board.Describe,
					"createTime":   board.CreateTime,
					"subscribes":   board.Subscribes,
					"messageCount": len(board.Messages),
				})
			}

			if logger != nil {
				logger.Debug(fmt.Sprintf("[IssuesRoute] Retrieved %d boards for session: %s", len(result), sessionId))
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    result,
			})
		})

		// 获取单个问题看板详情
		// GET /api/issues/boards/:boardId
		issueRouter.GET("/boards/:boardId", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId is required",
				})
				return
			}

			boardId := c.Param("boardId")

			contextManager := serverids.GetWorkflowPromptContextManager()

			sessionContext, err := contextManager.GetContext(sessionId)
			if err != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Session not found",
				})
				return
			}

			boards := sessionContext.GetIssureBoards()
			var board *interfaces.IIssueBoard
			for _, b := range boards {
				if b.IssueBoardId == boardId {
					board = &b
					break
				}
			}
			if board == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Issue board not found",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"issueBoardId": board.IssueBoardId,
					"title":        board.Title,
					"describe":     board.Describe,
					"createTime":   board.CreateTime,
					"subscribes":   board.Subscribes,
					"messageCount": len(board.Messages),
				},
			})
		})

		// 创建问题看板
		// POST /api/issues/boards
		issueRouter.POST("/boards", middleware.AuthenticateToken(), func(c *gin.Context) {
			var req struct {
				SessionId string `json:"sessionId" binding:"required"`
				Title     string `json:"title" binding:"required"`
				Describe  string `json:"describe"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if req.Title == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "title is required",
				})
				return
			}

			contextManager := serverids.GetWorkflowPromptContextManager()

			sessionContext, err := contextManager.GetContext(req.SessionId)
			if err != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Session not found",
				})
				return
			}

			boardId := generateBoardId()
			now := time.Now().UnixMilli()

			newBoard := interfaces.IIssueBoard{
				IssueBoardId: boardId,
				Title:        req.Title,
				Describe:     req.Describe,
				CreateTime:   now,
				Messages:     []interfaces.IIssueBoardSessionMessage{},
				Subscribes:   []interfaces.RunAgentInfo{},
			}
			// 获取当前看板列表并追加新看板
			sessionContext.AppendIssureBoard(newBoard)

			// 初始化消息队列和执行堆栈
			sessionContext.GetIssureBoardMessageQueue(boardId)

			if err := contextManager.SaveContext(sessionContext); err != nil {
				if logger != nil {
					logger.Error("[IssuesRoute] Failed to save context:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to save context",
				})
				return
			}

			if logger != nil {
				logger.Info(fmt.Sprintf("[IssuesRoute] Created board: %s, title: %s", boardId, req.Title))
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    newBoard,
			})
		})

		// 更新问题看板
		// PUT /api/issues/boards/:boardId
		issueRouter.PUT("/boards/:boardId", middleware.AuthenticateToken(), func(c *gin.Context) {
			var req struct {
				SessionId string `json:"sessionId" binding:"required"`
				Title     string `json:"title"`
				Describe  string `json:"describe"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			boardId := c.Param("boardId")

			contextManager := serverids.GetWorkflowPromptContextManager()

			sessionContext, err := contextManager.GetContext(req.SessionId)
			if err != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Session not found",
				})
				return
			}

			boards := sessionContext.GetIssureBoards()
			boardIndex := -1
			for i, b := range boards {
				if b.IssueBoardId == boardId {
					boardIndex = i
					break
				}
			}
			if boardIndex == -1 {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Issue board not found",
				})
				return
			}

			if req.Title != "" {
				boards[boardIndex].Title = req.Title
			}
			if req.Describe != "" {
				boards[boardIndex].Describe = req.Describe
			}

			if err := contextManager.SaveContext(sessionContext); err != nil {
				if logger != nil {
					logger.Error("[IssuesRoute] Failed to save context:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to save context",
				})
				return
			}

			board := boards[boardIndex]
			if logger != nil {
				logger.Info(fmt.Sprintf("[IssuesRoute] Updated board: %s", boardId))
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"issueBoardId": board.IssueBoardId,
					"title":        board.Title,
					"describe":     board.Describe,
					"createTime":   board.CreateTime,
					"subscribes":   board.Subscribes,
					"messageCount": len(board.Messages),
				},
			})
		})

		// 删除问题看板
		// DELETE /api/issues/boards/:boardId
		issueRouter.DELETE("/boards/:boardId", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId is required",
				})
				return
			}

			boardId := c.Param("boardId")

			contextManager := serverids.GetWorkflowPromptContextManager()

			sessionContext, err := contextManager.GetContext(sessionId)
			if err != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Session not found",
				})
				return
			}

			if err := sessionContext.DeleteIssureBoardMessage(boardId); err != nil {
				logger.Error("[IssuesRoute] 删除看板消息失败:", err)
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除看板消息失败",
				})
				return
			}

			if err := contextManager.SaveContext(sessionContext); err != nil {
				if logger != nil {
					logger.Error("[IssuesRoute] Failed to save context:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to save context",
				})
				return
			}

			logger.Info(fmt.Sprintf("[IssuesRoute] Deleted board: %s", boardId))
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "Issue board deleted",
			})
		})

		// ==================== 订阅管理 ====================

		// 获取看板的订阅者列表
		// GET /api/issues/boards/:boardId/subscribes
		issueRouter.GET("/boards/:boardId/subscribes", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId is required",
				})
				return
			}

			boardId := c.Param("boardId")

			contextManager := serverids.GetWorkflowPromptContextManager()

			sessionContext, err := contextManager.GetContext(sessionId)
			if err != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Session not found",
				})
				return
			}

			boards := sessionContext.GetIssureBoards()
			var board *interfaces.IIssueBoard
			for _, b := range boards {
				if b.IssueBoardId == boardId {
					board = &b
					break
				}
			}
			if board == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Issue board not found",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    board.Subscribes,
			})
		})

		// 添加订阅者到看板
		// POST /api/issues/boards/:boardId/subscribes
		issueRouter.POST("/boards/:boardId/subscribes", middleware.AuthenticateToken(), func(c *gin.Context) {
			var req struct {
				SessionId string `json:"sessionId" binding:"required"`
				Name      string `json:"name" binding:"required"`
				Type      string `json:"type" binding:"required"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if req.Name == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "name is required",
				})
				return
			}
			if req.Type != string(interfaces.RunAgentTypeAgent) && req.Type != string(interfaces.RunAgentTypeGroup) {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "type must be \"agent\" or \"group\"",
				})
				return
			}

			boardId := c.Param("boardId")

			contextManager := serverids.GetWorkflowPromptContextManager()

			sessionContext, err := contextManager.GetContext(req.SessionId)
			if err != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Session not found",
				})
				return
			}

			boards := sessionContext.GetIssureBoards()
			boardIndex := -1
			for i, b := range boards {
				if b.IssueBoardId == boardId {
					boardIndex = i
					break
				}
			}
			if boardIndex == -1 {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Issue board not found",
				})
				return
			}

			// 检查是否已订阅
			subscriber := interfaces.RunAgentInfo{
				Name: req.Name,
				Type: interfaces.RunAgentType(req.Type),
			}
			for _, s := range boards[boardIndex].Subscribes {
				if s.Name == subscriber.Name && s.Type == subscriber.Type {
					c.JSON(http.StatusConflict, gin.H{
						"success": false,
						"error":   "Already subscribed",
					})
					return
				}
			}

			// 添加订阅者
			boards[boardIndex].Subscribes = append(boards[boardIndex].Subscribes, subscriber)

			// 确保执行堆栈中有该订阅者的条目
			executeStack := sessionContext.GetIssureBoardExecuteStack()
			stackList := executeStack[boardId]
			stackExists := false
			for _, s := range stackList {
				if s.RunAgentInfo.Name == subscriber.Name && s.RunAgentInfo.Type == subscriber.Type {
					stackExists = true
					break
				}
			}
			if !stackExists {
				stackList = append(stackList, interfaces.IssureBoardStack{
					RunAgentInfo: subscriber,
					Stack:        nil,
				})
				executeStack[boardId] = stackList
			}

			if err := contextManager.SaveContext(sessionContext); err != nil {
				if logger != nil {
					logger.Error("[IssuesRoute] Failed to save context:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to save context",
				})
				return
			}

			if logger != nil {
				logger.Info(fmt.Sprintf("[IssuesRoute] Added subscriber %s(%s) to board: %s", req.Name, req.Type, boardId))
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    subscriber,
			})
		})

		// 移除看板的订阅者
		// DELETE /api/issues/boards/:boardId/subscribes/:subscriberName
		issueRouter.DELETE("/boards/:boardId/subscribes/:subscriberName", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId is required",
				})
				return
			}

			agentType := c.Query("type")
			if agentType != string(interfaces.RunAgentTypeAgent) && agentType != string(interfaces.RunAgentTypeGroup) {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "type must be \"agent\" or \"group\"",
				})
				return
			}

			boardId := c.Param("boardId")
			subscriberName := c.Param("subscriberName")

			contextManager := serverids.GetWorkflowPromptContextManager()

			sessionContext, err := contextManager.GetContext(sessionId)
			if err != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Session not found",
				})
				return
			}

			boards := sessionContext.GetIssureBoards()
			boardIndex := -1
			for i, b := range boards {
				if b.IssueBoardId == boardId {
					boardIndex = i
					break
				}
			}
			if boardIndex == -1 {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Issue board not found",
				})
				return
			}

			// 查找并移除订阅者
			subIndex := -1
			for i, s := range boards[boardIndex].Subscribes {
				if s.Name == subscriberName && s.Type == interfaces.RunAgentType(agentType) {
					subIndex = i
					break
				}
			}
			if subIndex == -1 {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Subscriber not found",
				})
				return
			}

			boards[boardIndex].Subscribes = append(
				boards[boardIndex].Subscribes[:subIndex],
				boards[boardIndex].Subscribes[subIndex+1:]...,
			)

			// 清理执行堆栈中该订阅者的条目
			executeStack := sessionContext.GetIssureBoardExecuteStack()
			if stackList, ok := executeStack[boardId]; ok {
				stackIndex := -1
				for i, s := range stackList {
					if s.RunAgentInfo.Name == subscriberName && s.RunAgentInfo.Type == interfaces.RunAgentType(agentType) {
						stackIndex = i
						break
					}
				}
				if stackIndex != -1 {
					executeStack[boardId] = append(stackList[:stackIndex], stackList[stackIndex+1:]...)
				}
			}

			if err := contextManager.SaveContext(sessionContext); err != nil {
				if logger != nil {
					logger.Error("[IssuesRoute] Failed to save context:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to save context",
				})
				return
			}

			if logger != nil {
				logger.Info(fmt.Sprintf("[IssuesRoute] Removed subscriber %s(%s) from board: %s", subscriberName, agentType, boardId))
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "Subscriber removed",
			})
		})

		// ==================== 消息 ====================

		// 获取指定问题看板的消息列表
		// GET /api/issues/boards/:boardId/messages
		issueRouter.GET("/boards/:boardId/messages", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId is required",
				})
				return
			}

			boardId := c.Param("boardId")

			contextManager := serverids.GetWorkflowPromptContextManager()

			sessionContext, err := contextManager.GetContext(sessionId)
			if err != nil || sessionContext == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Session not found",
				})
				return
			}

			boards := sessionContext.GetIssureBoards()
			var board *interfaces.IIssueBoard
			for _, b := range boards {
				if b.IssueBoardId == boardId {
					board = &b
					break
				}
			}
			if board == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Issue board not found",
				})
				return
			}

			messages := board.Messages

			if logger != nil {
				logger.Debug(fmt.Sprintf("[IssuesRoute] Retrieved %d messages for board: %s", len(messages), boardId))
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"board": gin.H{
						"issueBoardId": board.IssueBoardId,
						"title":        board.Title,
						"describe":     board.Describe,
						"subscribes":   board.Subscribes,
					},
					"messages": messages,
				},
			})
		})
	}
}
