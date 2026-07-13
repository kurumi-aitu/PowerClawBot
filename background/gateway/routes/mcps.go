package routes

import (
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/middleware"

	"github.com/gin-gonic/gin"
)

// RegisterMcpRoutes 注册 MCP 服务相关路由
func RegisterMcpRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	mcpRouter := router.Group("/mcps")
	{
		// 获取所有 MCP 服务列表
		mcpRouter.GET("", middleware.AuthenticateToken(), func(c *gin.Context) {
			toolManager := serverids.GetToolsManager()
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
		mcpRouter.POST("", middleware.AuthenticateToken(), func(c *gin.Context) {
			var req interfaces.MCPClientConfig
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if req.ID == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "id 为必填项",
				})
				return
			}
			if req.Name == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "name 为必填项",
				})
				return
			}

			toolManager := serverids.GetToolsManager()

			// 检查 id 和 name 是否已存在
			existing, _ := toolManager.GetAllMcpServices()
			for _, svc := range existing {
				if svc.Config.ID == req.ID {
					c.JSON(http.StatusConflict, gin.H{
						"success": false,
						"error":   "id 已存在: " + req.ID,
					})
					return
				}
				if svc.Name == req.Name {
					c.JSON(http.StatusConflict, gin.H{
						"success": false,
						"error":   "name 已存在: " + req.Name,
					})
					return
				}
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
		mcpRouter.PUT("/:name", middleware.AuthenticateToken(), func(c *gin.Context) {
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
		mcpRouter.DELETE("/:name", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			toolManager := serverids.GetToolsManager()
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
		mcpRouter.GET("/:name/status", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			toolManager := serverids.GetToolsManager()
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

		// 重新加载指定 MCP 服务（断开后重新连接）
		mcpRouter.POST("/:name/reload", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			toolManager := serverids.GetToolsManager()
			if err := toolManager.ReloadMcpClient(name); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "重新加载 MCP 服务失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "MCP 服务重新加载成功",
			})
		})
	}
}
