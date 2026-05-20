package routes

import (
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"

	"github.com/gin-gonic/gin"
)

// RegisterToolRoutes 注册工具相关路由
func RegisterToolRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	toolRouter := router.Group("/tools")
	{
		// 获取所有工具列表
		toolRouter.GET("", func(c *gin.Context) {
			toolManager := serverids.GetToolsManager()
			if toolManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "工具管理器服务不可用",
				})
				return
			}

			tools := toolManager.GetTools()
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    tools,
			})
		})

		// 获取单个工具详情
		toolRouter.GET("/:name", func(c *gin.Context) {
			name := c.Param("name")
			toolManager := serverids.GetToolsManager()
			if toolManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "工具管理器服务不可用",
				})
				return
			}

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

		// 禁用/启用工具
		toolRouter.POST("/:name/disable", func(c *gin.Context) {
			name := c.Param("name")
			var req struct {
				Disabled bool `json:"disabled"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效",
				})
				return
			}

			toolManager := serverids.GetToolsManager()
			if toolManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "工具管理器服务不可用",
				})
				return
			}

			if req.Disabled {
				if err := toolManager.DisableTool(name); err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "禁用工具失败: " + err.Error(),
					})
					return
				}
			} else {
				if err := toolManager.EnableTool(name); err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "启用工具失败: " + err.Error(),
					})
					return
				}
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "工具状态更新成功",
				"data":    gin.H{"name": name, "disabled": req.Disabled},
			})
		})
	}
}
