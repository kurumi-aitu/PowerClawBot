package routes

import (
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"

	"github.com/gin-gonic/gin"
)

// RegisterMcpRoutes 注册 MCP 服务相关路由
func RegisterMcpRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	mcpRouter := router.Group("/mcps")
	{
		// 获取所有 MCP 服务列表
		mcpRouter.GET("", func(c *gin.Context) {
			toolManager := serverids.GetToolsManager()
			if toolManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "工具管理器服务不可用",
				})
				return
			}

			services, err := toolManager.GetAllMcpServices()
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取 MCP 服务失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    services,
			})
		})

		// 添加 MCP 服务
		mcpRouter.POST("", func(c *gin.Context) {
			var req interfaces.MCPClientConfig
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
					"error":   "名称为必填项",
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

			library, err := toolManager.AppendMcpClient(req)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "添加 MCP 服务失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "MCP 服务添加成功",
				"data":    library,
			})
		})

		// 更新 MCP 服务配置
		mcpRouter.PUT("/:name", func(c *gin.Context) {
			name := c.Param("name")
			var req interfaces.MCPClientConfig
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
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

			success, err := toolManager.UpdateMcpClient(name, req)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "更新 MCP 服务失败: " + err.Error(),
				})
				return
			}

			if !success {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "MCP 服务不存在",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "MCP 服务更新成功",
			})
		})

		// 删除 MCP 服务
		mcpRouter.DELETE("/:name", func(c *gin.Context) {
			name := c.Param("name")
			toolManager := serverids.GetToolsManager()
			if toolManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "工具管理器服务不可用",
				})
				return
			}

			library, err := toolManager.RemoveMcpClient(name)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除 MCP 服务失败: " + err.Error(),
				})
				return
			}

			if library == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "MCP 服务不存在",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "MCP 服务删除成功",
			})
		})

		// 获取 MCP 服务状态
		mcpRouter.GET("/:name/status", func(c *gin.Context) {
			name := c.Param("name")
			toolManager := serverids.GetToolsManager()
			if toolManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "工具管理器服务不可用",
				})
				return
			}

			connected, err := toolManager.GetMcpClientStatus(name)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取状态失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"name":      name,
					"connected": connected,
				},
			})
		})
	}
}
