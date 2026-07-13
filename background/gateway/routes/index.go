package routes

import (
	serverids "power-claw-bot/common/serverIds"
	"time"

	"github.com/gin-gonic/gin"
)

// RegisterRoutes 注册所有 API 路由
func RegisterRoutes(router *gin.RouterGroup) {
	logger := serverids.GetLogger()

	// 注册各模块路由
	RegisterUserRoutes(router, logger)
	RegisterAgentRoutes(router, logger)
	RegisterToolRoutes(router, logger)
	RegisterSkillRoutes(router, logger)
	RegisterConfigRoutes(router, logger)
	RegisterModelRoutes(router, logger)
	RegisterLogRoutes(router, logger)
	RegisterSessionRoutes(router, logger)
	RegisterKnowledgeRoutes(router, logger)
	RegisterKnowledgesRoutes(router, logger)
	RegisterMessageRoutes(router, logger)
	RegisterUploadRoutes(router, logger)
	RegisterWorkspaceRoutes(router, logger)
	RegisterMcpRoutes(router, logger)
	RegisterIssueRoutes(router, logger)
	RegisterTaskRoutes(router, logger)
	RegisterUserEnvsRoutes(router, logger)

	// 健康检查端点
	router.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{
			"success":   true,
			"message":   "网关服务正在运行",
			"timestamp": time.Now().Format(time.RFC3339),
		})
	})
}
