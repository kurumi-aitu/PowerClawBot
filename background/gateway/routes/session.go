package routes

import (
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/middleware"

	"github.com/gin-gonic/gin"
)

// RegisterSessionRoutes 注册会话相关路由
func RegisterSessionRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	sessionRouter := router.Group("/session")
	{
		// 创建新会话
		// POST /api/session/create
		sessionRouter.POST("/create", middleware.AuthenticateToken(), func(c *gin.Context) {
			// 从认证中间件获取用户名
			authUser := middleware.GetAuthUser(c)
			if authUser == nil || authUser.Username == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户未认证",
				})
				return
			}

			username := authUser.Username

			contextManager := serverids.GetWorkflowPromptContextManager()

			// 创建新会话上下文
			ctx, err := contextManager.CreateContext(username)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建会话失败: " + err.Error(),
				})
				return
			}

			// 保存会话上下文
			if err := contextManager.SaveContext(ctx); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存会话失败: " + err.Error(),
				})
				return
			}

			sessionId := ctx.GetSessionId()
			workspaceDir := ctx.GetWorkspaceDir()
			if logger != nil {
				logger.Info("[SessionRoute] 会话已创建: sessionId=%s, username=%s, workspaceDir=%s", sessionId, username, workspaceDir)
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"data": gin.H{
					"sessionId":    sessionId,
					"workspaceDir": workspaceDir,
				},
			})
		})

		// 获取用户会话历史
		sessionRouter.GET("/history", middleware.AuthenticateToken(), func(c *gin.Context) {
			// 从认证中间件获取用户名
			authUser := middleware.GetAuthUser(c)
			if authUser == nil || authUser.Username == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户未认证",
				})
				return
			}

			username := authUser.Username

			contextManager := serverids.GetWorkflowPromptContextManager()

			history, err := contextManager.GetUserHistorySessions(username)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取会话历史失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    history,
			})
		})

		// 获取用户最新会话
		sessionRouter.GET("/latest", middleware.AuthenticateToken(), func(c *gin.Context) {
			// 从认证中间件获取用户名
			authUser := middleware.GetAuthUser(c)
			if authUser == nil || authUser.Username == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户未认证",
				})
				return
			}

			username := authUser.Username

			contextManager := serverids.GetWorkflowPromptContextManager()

			sessionId, err := contextManager.GetUserLatestSession(username)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取最新会话失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"sessionId": sessionId,
				},
			})
		})

		// 删除会话（同时删除本地文件）
		sessionRouter.DELETE("/:sessionId", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Param("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "会话ID不能为空",
				})
				return
			}

			contextManager := serverids.GetWorkflowPromptContextManager()

			if err := contextManager.DeleteSession(sessionId); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除会话失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    nil,
			})
		})

		// 修改会话标题
		sessionRouter.PUT("/:sessionId/title", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Param("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "会话ID不能为空",
				})
				return
			}

			var req struct {
				Title string `json:"title" binding:"required"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "标题不能为空",
				})
				return
			}

			contextManager := serverids.GetWorkflowPromptContextManager()

			if err := contextManager.UpdateSessionTitle(sessionId, req.Title); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "修改会话标题失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    nil,
			})
		})
	}
}
