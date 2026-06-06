package routes

import (
	"net/http"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/gateway/middleware"

	serverids "power-claw-bot/common/serverIds"

	"github.com/gin-gonic/gin"
)

// RegisterKnowledgesRoutes 注册知识库组相关路由
func RegisterKnowledgesRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	knowledgesRouter := router.Group("/knowledges")
	{
		// 获取知识库组列表
		// GET /api/knowledges/groups
		knowledgesRouter.GET("/groups", middleware.AuthenticateToken(), func(c *gin.Context) {
			// 从认证中间件获取用户名
			authUser := middleware.GetAuthUser(c)
			if authUser == nil || authUser.Username == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户未认证",
				})
				return
			}

			knowledgeManager := serverids.GetKnowledgeManager()
			result, err := knowledgeManager.ListGroups(authUser.Username)
			if err != nil {
				if logger != nil {
					logger.Error("[KnowledgesRoute] 获取知识库组列表失败:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取知识库组列表失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    result,
			})
		})
	}
}
