package routes

import (
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/middleware"

	"github.com/gin-gonic/gin"
)

// RegisterToolRoutes 注册工具相关路由
func RegisterToolRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	toolRouter := router.Group("/tools")
	{
		// 获取所有工具列表
		toolRouter.GET("", middleware.AuthenticateToken(), func(c *gin.Context) {
			toolManager := serverids.GetToolsManager()
			tools := toolManager.GetTools()
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    tools,
			})
		})

		// 获取单个工具详情
		toolRouter.GET("/:name", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			toolManager := serverids.GetToolsManager()
			tool, err := toolManager.GetTool(name)
			if err != nil || tool == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "工具不存在",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    tool,
			})
		})

	}
}
