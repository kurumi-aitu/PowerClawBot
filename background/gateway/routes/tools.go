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

		// 测试工具调用
		toolRouter.POST("/:name/test", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")

			// 获取当前用户
			authUser := middleware.GetAuthUser(c)
			if authUser == nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "未获取到用户信息",
				})
				return
			}

			// 获取用户工具库管理器
			userToolsManager := serverids.GetUserToolsLibraryManager()

			// 获取用户的工具
			tool, err := userToolsManager.GetToolForUserByToolName(authUser.UserId, name)
			if err != nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "工具不存在: " + err.Error(),
				})
				return
			}

			// 解析参数
			var args map[string]interface{}
			if err := c.ShouldBindJSON(&args); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数格式错误",
				})
				return
			}

			// 检查工具库
			if tool.ToolLibrary == nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "工具没有绑定工具库",
				})
				return
			}

			// 创建简化的调用上下文
			context := &interfaces.ToolCallContext{
				ToolName: name,
			}

			// 调用工具
			result, err := tool.ToolLibrary.Call(context, args)
			if err != nil {
				c.JSON(http.StatusOK, gin.H{
					"success": false,
					"error":   err.Error(),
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
