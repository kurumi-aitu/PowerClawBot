package gateway

import (
	"fmt"
	"net/http"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/coding_agent_gateway/service"
	"power-claw-bot/common/interfaces"

	"github.com/gin-gonic/gin"
)

// RegisterCodingAgentRoutes 注册 coding agent 相关路由
func RegisterCodingAgentRoutes(router *gin.RouterGroup, logger interfaces.ILogger, gitSvc *service.GitService) {
	agentRouter := router.Group("/coding-agent")
	{
		// ==================== 快照（Snapshot）相关路由 ====================

		// 创建快照
		agentRouter.POST("/snapshots", func(c *gin.Context) {
			var req models.CreateSnapshotRequest
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if err := gitSvc.CreateTag(req.WorkspacePath, req.Name, req.Message); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建快照失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "快照创建成功",
			})
		})

		// 获取快照列表
		agentRouter.GET("/snapshots", func(c *gin.Context) {
			workspacePath := c.Query("workspacePath")
			if workspacePath == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "workspacePath 参数不能为空",
				})
				return
			}

			snapshots, err := gitSvc.ListTags(workspacePath)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取快照列表失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    snapshots,
			})
		})

		// 删除快照
		agentRouter.DELETE("/snapshots/:name", func(c *gin.Context) {
			name := c.Param("name")
			workspacePath := c.Query("workspacePath")
			if workspacePath == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "workspacePath 参数不能为空",
				})
				return
			}

			if err := gitSvc.DeleteTag(workspacePath, name); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除快照失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "快照已删除",
			})
		})

		// ==================== 历史（History）相关路由 ====================

		// 提交当前更改并推送
		agentRouter.POST("/history", func(c *gin.Context) {
			var req models.CreateCommitRequest
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if err := gitSvc.CommitAndPush(req.WorkspacePath, req.Message); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "提交失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "提交并推送成功",
			})
		})

		// 获取提交历史
		agentRouter.GET("/history", func(c *gin.Context) {
			workspacePath := c.Query("workspacePath")
			if workspacePath == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "workspacePath 参数不能为空",
				})
				return
			}

			// 可选参数：limit
			limit := 50
			if limitStr := c.Query("limit"); limitStr != "" {
				fmt.Sscanf(limitStr, "%d", &limit)
			}

			history, err := gitSvc.GetHistory(workspacePath, limit)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取提交历史失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    history,
			})
		})
	}
}
