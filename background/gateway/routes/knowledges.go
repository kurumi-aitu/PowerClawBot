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
			// 获取用户 token
			userToken := middleware.GetRawToken(c)
			if userToken == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户 token 为空",
				})
				return
			}

			knowledgeManager := serverids.GetKnowledgeManager()
			result, err := knowledgeManager.ListGroups(userToken)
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
