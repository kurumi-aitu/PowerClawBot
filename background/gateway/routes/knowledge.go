package routes

import (
	"net/http"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/gateway/middleware"
	"strings"

	serverids "power-claw-bot/common/serverIds"

	"github.com/gin-gonic/gin"
)

// getKnowledgeManager 获取知识库管理器
func getKnowledgeManager() interfaces.IKnowledgeManager {
	return serverids.GetKnowledgeManager()
}

// RegisterKnowledgeRoutes 注册知识库相关路由
func RegisterKnowledgeRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	knowledgeRouter := router.Group("/knowledge")
	{
		// 查询知识库
		// POST /api/knowledge/query
		knowledgeRouter.POST("/query", middleware.AuthenticateToken(), func(c *gin.Context) {
			var req struct {
				Query       string   `json:"query"`
				KnowledgeIds []string `json:"knowledgeIds"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if req.Query == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "查询内容为必填项",
				})
				return
			}

			// 获取用户 token
			userToken := middleware.GetRawToken(c)
			if userToken == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户 token 为空",
				})
				return
			}

			knowledgeManager := getKnowledgeManager()
			result, err := knowledgeManager.Query(req.Query, req.KnowledgeIds, userToken)
			if err != nil {
				if logger != nil {
					logger.Error("[KnowledgeRoute] Error querying knowledge:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "查询知识库失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": result.Success,
				"data":    result.Content,
			})
		})

		// 语义搜索知识库（GET 方式，兼容旧接口）
		// GET /api/knowledge/search?q=query&knowledgeIds=id1,id2
		knowledgeRouter.GET("/search", middleware.AuthenticateToken(), func(c *gin.Context) {
			query := c.Query("q")
			if query == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "查询内容为必填项",
				})
				return
			}

			// 获取用户 token
			userToken := middleware.GetRawToken(c)
			if userToken == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户 token 为空",
				})
				return
			}

			knowledgeManager := getKnowledgeManager()
			var knowledgeIds []string
			if idsParam := c.Query("knowledgeIds"); idsParam != "" {
				for _, id := range strings.Split(idsParam, ",") {
					if trimmed := strings.TrimSpace(id); trimmed != "" {
						knowledgeIds = append(knowledgeIds, trimmed)
					}
				}
			}

			result, err := knowledgeManager.Query(query, knowledgeIds, userToken)
			if err != nil {
				if logger != nil {
					logger.Error("[KnowledgeRoute] Error searching knowledge:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "搜索失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": result.Success,
				"data":    result.Content,
			})
		})
	}
}
