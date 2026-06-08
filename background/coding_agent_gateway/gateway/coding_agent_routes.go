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
func RegisterCodingAgentRoutes(router *gin.RouterGroup, logger interfaces.ILogger, gitSvc service.IGitService, sessionSvc *service.SessionService) {
	agentRouter := router.Group("/coding-agent")

	// 辅助函数：从 sessionId 获取工作空间路径
	getWorkspacePath := func(sessionId string) (string, error) {
		workspace := sessionSvc.GetWorkspaceFromCache(sessionId)
		if workspace == nil {
			return "", fmt.Errorf("会话 %s 的工作空间信息未初始化，请先调用 /session/init", sessionId)
		}
		return workspace.WorkspaceDir, nil
	}

	{
		// ==================== 会话（Session）相关路由 ====================

		// 初始化会话，获取工作空间信息
		agentRouter.POST("/session/init", func(c *gin.Context) {
			var req models.InitSessionRequest
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 获取会话的工作空间信息（优先从缓存获取）
			workspace, err := sessionSvc.GetWorkspace(req.SessionId, req.Token)
			if err != nil {
				logger.Error(fmt.Sprintf("[CodingAgentRoutes] 获取工作空间信息失败: %v", err))
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取工作空间信息失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": models.InitSessionResponse{
					WorkspaceDir: workspace.WorkspaceDir,
				},
			})
		})

		// 创建仓库（初始化工作空间 + git init + 配置远程仓库）
		agentRouter.POST("/repo/create", func(c *gin.Context) {
			var req models.CreateRepoRequest
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 通过 sessionId 获取工作空间路径
			workspacePath, err := getWorkspacePath(req.SessionId)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			// 初始化工作空间
			if err := gitSvc.InitWorkspace(workspacePath, req.RepoName); err != nil {
				logger.Error(fmt.Sprintf("[CodingAgentRoutes] 创建仓库失败: %v", err))
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建仓库失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "仓库创建成功",
			})
		})

		// 删除仓库（删除工作空间目录）
		agentRouter.DELETE("/repo", func(c *gin.Context) {
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId 参数不能为空",
				})
				return
			}

			// 通过 sessionId 获取工作空间路径
			workspacePath, err := getWorkspacePath(sessionId)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			// 删除工作空间
			if err := gitSvc.DeleteWorkspace(workspacePath); err != nil {
				logger.Error(fmt.Sprintf("[CodingAgentRoutes] 删除仓库失败: %v", err))
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除仓库失败: " + err.Error(),
				})
				return
			}

			// 清除会话缓存
			sessionSvc.InvalidateCache(sessionId)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "仓库已删除",
			})
		})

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

			// 通过 sessionId 获取工作空间路径
			workspacePath, err := getWorkspacePath(req.SessionId)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			if err := gitSvc.CreateTag(workspacePath, req.Name, req.Message); err != nil {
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
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId 参数不能为空",
				})
				return
			}

			// 通过 sessionId 获取工作空间路径
			workspacePath, err := getWorkspacePath(sessionId)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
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
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId 参数不能为空",
				})
				return
			}

			// 通过 sessionId 获取工作空间路径
			workspacePath, err := getWorkspacePath(sessionId)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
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

			// 通过 sessionId 获取工作空间路径
			workspacePath, err := getWorkspacePath(req.SessionId)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			// 检查是否有未提交的更改
			hasChanges, err := gitSvc.HasChanges(workspacePath)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "检查变更状态失败: " + err.Error(),
				})
				return
			}
			if !hasChanges {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "当前没有变更无需提交",
				})
				return
			}

			if err := gitSvc.CommitAndPush(workspacePath, req.Message); err != nil {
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
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId 参数不能为空",
				})
				return
			}

			// 通过 sessionId 获取工作空间路径
			workspacePath, err := getWorkspacePath(sessionId)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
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
