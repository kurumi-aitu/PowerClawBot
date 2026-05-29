package routes

import (
	"net/http"
	"power-claw-bot/common/interfaces"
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
		knowledgeRouter.POST("/query", func(c *gin.Context) {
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
					"error":   "query is required",
				})
				return
			}

			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			username := c.GetString("username")
			result, err := knowledgeManager.Query(req.Query, req.KnowledgeIds, username)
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
		knowledgeRouter.GET("/search", func(c *gin.Context) {
			query := c.Query("q")
			if query == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "Query is required",
				})
				return
			}

			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			var knowledgeIds []string
			if idsParam := c.Query("knowledgeIds"); idsParam != "" {
				for _, id := range strings.Split(idsParam, ",") {
					if trimmed := strings.TrimSpace(id); trimmed != "" {
						knowledgeIds = append(knowledgeIds, trimmed)
					}
				}
			}

			result, err := knowledgeManager.Query(query, knowledgeIds, "")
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
