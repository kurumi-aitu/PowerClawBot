package routes

import (
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"

	"github.com/gin-gonic/gin"
)

// RegisterSessionRoutes 注册会话相关路由
func RegisterSessionRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	sessionRouter := router.Group("/session")
	{
		// 获取用户会话历史
		sessionRouter.GET("/history", func(c *gin.Context) {
			username := c.Query("username")
			if username == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "用户名不能为空",
				})
				return
			}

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
		sessionRouter.GET("/latest", func(c *gin.Context) {
			username := c.Query("username")
			if username == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "用户名不能为空",
				})
				return
			}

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
	}
}
