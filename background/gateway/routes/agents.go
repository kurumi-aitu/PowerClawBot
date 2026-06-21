package routes

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/middleware"
	"strings"

	"github.com/gin-gonic/gin"
)

// RegisterAgentRoutes 注册智能体相关路由
func RegisterAgentRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	agentRouter := router.Group("/agents")
	{
		// 获取所有智能体列表
		agentRouter.GET("", middleware.AuthenticateToken(), func(c *gin.Context) {
			agentManager := getAgentManager()
			agents := agentManager.GetAgents()
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    agents,
			})
		})

		// 创建智能体
		agentRouter.POST("/", middleware.AuthenticateToken(), func(c *gin.Context) {
			var agentData messages.Agent
			if err := c.ShouldBindJSON(&agentData); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 验证必填字段
			if agentData.Name == "" || agentData.Describe == "" || agentData.SystemPrompt == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "名称、描述和系统提示词为必填项",
				})
				return
			}

			agentManager := getAgentManager()
			createdAgent, err := agentManager.CreateAgent(agentData)
			if err != nil {
				if strings.Contains(err.Error(), "已存在") {
					c.JSON(http.StatusConflict, gin.H{
						"success": false,
						"error":   err.Error(),
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建智能体失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "智能体创建成功",
				"data":    createdAgent,
			})
		})

		// 获取单个智能体详情
		agentRouter.GET("/:name", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			agentManager := getAgentManager()
			agent := agentManager.GetAgent(name)
			if agent == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "智能体不存在",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    agent,
			})
		})

		// 更新智能体
		agentRouter.PUT("/:name", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			var agentData messages.Agent
			if err := c.ShouldBindJSON(&agentData); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			agentManager := getAgentManager()
			// 先读取现有的智能体
			existingAgent := agentManager.GetAgent(name)
			if existingAgent == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "智能体不存在",
				})
				return
			}

			// 合并更新数据
			agentData.Name = name
			if agentData.Describe == "" {
				agentData.Describe = existingAgent.Describe
			}
			if agentData.SystemPrompt == "" {
				agentData.SystemPrompt = existingAgent.SystemPrompt
			}
			// 保留原有的 IsEnabled 状态（前端更新时通常不传此字段）
			// 注意：Go 的 bool 零值是 false，如果前端不传 isEnabled，会默认为 false
			// 因此需要从现有智能体保留此字段
			agentData.IsEnabled = existingAgent.IsEnabled

			if err := agentManager.UpdateAgent(agentData); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "更新智能体失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "智能体更新成功",
				"data":    agentData,
			})
		})

		// 删除智能体
		agentRouter.DELETE("/:name", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			agentManager := getAgentManager()
			if err := agentManager.DeleteAgent(name); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除智能体失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "智能体删除成功",
				"data":    gin.H{"name": name},
			})
		})

		// 禁用/启用智能体
		agentRouter.POST("/:name/disable", middleware.AuthenticateToken(), func(c *gin.Context) {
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

			agentManager := getAgentManager()
			if req.Disabled {
				if err := agentManager.DisableAgent(name); err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "禁用智能体失败: " + err.Error(),
					})
					return
				}
			} else {
				if err := agentManager.EnableAgent(name); err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "启用智能体失败: " + err.Error(),
					})
					return
				}
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "智能体状态更新成功",
				"data":    gin.H{"name": name, "disabled": req.Disabled},
			})
		})

		// 克隆智能体
		agentRouter.POST("/:name/clone", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			var req struct {
				NewName string `json:"newName" binding:"required"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "新名称为必填项",
				})
				return
			}

			agentManager := getAgentManager()
			// 获取源智能体
			sourceAgent := agentManager.GetAgent(name)
			if sourceAgent == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "源智能体不存在",
				})
				return
			}

			// 创建克隆
			clonedAgent := sourceAgent
			clonedAgent.Name = req.NewName
			clonedAgent.Describe = sourceAgent.Describe + " (克隆)"

			createdAgent, err := agentManager.CreateAgent(*clonedAgent)
			if err != nil {
				if strings.Contains(err.Error(), "已存在") {
					c.JSON(http.StatusConflict, gin.H{
						"success": false,
						"error":   err.Error(),
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "克隆智能体失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "智能体克隆成功",
				"data":    createdAgent,
			})
		})

		// ============ 导出单个智能体 ============

		// 导出单个智能体
		agentRouter.GET("/:name/export", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			service := serverids.GetImportAndExportService()

			result, err := service.ExportAgent(name)
			if err != nil {
				if strings.Contains(err.Error(), "不存在") {
					c.JSON(http.StatusNotFound, gin.H{
						"success": false,
						"error":   err.Error(),
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "导出智能体失败: " + err.Error(),
				})
				return
			}

			// 验证文件是否存在
			if _, err := os.Stat(result.ZipPath); os.IsNotExist(err) {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "导出文件不存在",
				})
				return
			}

			// 设置响应头
			c.Header("Content-Type", "application/zip")
			c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s.zip"; filename*=UTF-8''%s.zip`,
				sanitizeHeaderFileName(name), url.QueryEscape(name)))

			// 发送文件
			c.File(result.ZipPath)

			// 发送完成后删除临时文件
			if err := os.Remove(result.ZipPath); err != nil {
				logger.Warn("[AgentsRoute] 删除临时导出文件失败: " + result.ZipPath + ", 错误: " + err.Error())
			} else {
				logger.Info("[AgentsRoute] 临时导出文件已删除: " + result.ZipPath)
			}
		})

		// ============ 智能体组相关接口 ============

		// 获取所有智能体组
		agentRouter.GET("/groups/list", middleware.AuthenticateToken(), func(c *gin.Context) {
			agentManager := getAgentManager()
			groups := agentManager.GetGroups()
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    groups,
			})
		})

		// 创建智能体组
		agentRouter.POST("/groups/create", middleware.AuthenticateToken(), func(c *gin.Context) {
			var req struct {
				Name       string `json:"name" binding:"required"`
				Describe   string `json:"describe"`
				EntryAgent string `json:"entryAgent"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			agentManager := getAgentManager()
			group, err := agentManager.CreateGroup(req.Name, req.Describe, req.EntryAgent)
			if err != nil {
				if strings.Contains(err.Error(), "已存在") {
					c.JSON(http.StatusConflict, gin.H{
						"success": false,
						"error":   err.Error(),
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建组失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "组创建成功",
				"data":    group,
			})
		})

		// 删除智能体组
		agentRouter.DELETE("/groups/:name", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			agentManager := getAgentManager()
			if err := agentManager.DeleteGroup(name); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除组失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "组删除成功",
				"data":    gin.H{"name": name},
			})
		})

		// 获取指定组的所有成员
		agentRouter.GET("/groups/:name/members", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			agentManager := getAgentManager()
			members, err := agentManager.GetGroupMembers(name)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取组成员失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    members,
			})
		})

		// 添加成员到组
		agentRouter.POST("/groups/:name/members", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			var req struct {
				AgentName string `json:"agentName" binding:"required"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效",
				})
				return
			}

			agentManager := getAgentManager()
			group, err := agentManager.AddMemberToGroup(name, req.AgentName)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "添加成员失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "成员添加成功",
				"data":    group,
			})
		})

		// 从组中移除成员
		agentRouter.DELETE("/groups/:name/members/:agentName", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			agentName := c.Param("agentName")
			agentManager := getAgentManager()
			group, err := agentManager.RemoveMemberFromGroup(name, agentName)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "移除成员失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "成员移除成功",
				"data":    group,
			})
		})

		// 导出智能体组
		agentRouter.GET("/groups/:name/export", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			service := serverids.GetImportAndExportService()

			result, err := service.ExportGroup(name)
			if err != nil {
				if strings.Contains(err.Error(), "不存在") {
					c.JSON(http.StatusNotFound, gin.H{
						"success": false,
						"error":   err.Error(),
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "导出组失败: " + err.Error(),
				})
				return
			}

			// 验证文件是否存在
			if _, err := os.Stat(result.ZipPath); os.IsNotExist(err) {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "导出文件不存在",
				})
				return
			}

			// 设置响应头
			c.Header("Content-Type", "application/zip")
			c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s.zip"; filename*=UTF-8''%s.zip`,
				sanitizeHeaderFileName(name), url.QueryEscape(name)))

			// 发送文件
			c.File(result.ZipPath)

			// 发送完成后删除临时文件
			if err := os.Remove(result.ZipPath); err != nil {
				logger.Warn("[AgentsRoute] 删除临时导出文件失败: " + result.ZipPath + ", 错误: " + err.Error())
			} else {
				logger.Info("[AgentsRoute] 临时导出文件已删除: " + result.ZipPath)
			}
		})

		// 检查导入冲突
		agentRouter.POST("/import/check", middleware.AuthenticateToken(), func(c *gin.Context) {
			file, err := c.FormFile("file")
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "未上传文件",
				})
				return
			}

			// 保存上传的文件
			uploadDir := filepath.Join(getConfig().GetRootDir(), ".tmp", "uploads")
			os.MkdirAll(uploadDir, 0755)
			uploadPath := filepath.Join(uploadDir, filepath.Base(file.Filename))
			if err := c.SaveUploadedFile(file, uploadPath); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存上传文件失败",
				})
				return
			}
			defer os.Remove(uploadPath)

			service := serverids.GetImportAndExportService()
			report, err := service.CheckConflicts(uploadPath)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "检查冲突失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    report,
			})
		})

		// 导入智能体/组（SSE 进度推送）
		agentRouter.POST("/import", middleware.AuthenticateToken(), func(c *gin.Context) {
			file, err := c.FormFile("file")
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "未上传文件",
				})
				return
			}

			// 保存上传的文件
			uploadDir := filepath.Join(getConfig().GetRootDir(), ".tmp", "uploads")
			os.MkdirAll(uploadDir, 0755)
			uploadPath := filepath.Join(uploadDir, filepath.Base(file.Filename))
			if err := c.SaveUploadedFile(file, uploadPath); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存上传文件失败",
				})
				return
			}
			defer os.Remove(uploadPath)

			overwrite := c.PostForm("overwrite") == "true"

			// 设置 SSE 响应头
			c.Header("Content-Type", "text/event-stream")
			c.Header("Cache-Control", "no-cache")
			c.Header("Connection", "keep-alive")

			service := serverids.GetImportAndExportService()

			// 定义进度回调函数
			callback := func(progress interfaces.ImportProgress) {
				data, _ := json.Marshal(progress)
				c.SSEvent("progress", string(data))
				c.Writer.Flush()
			}

			result, err := service.Import(uploadPath, overwrite, callback)
			if err != nil {
				if strings.Contains(err.Error(), "冲突") {
					c.SSEvent("error", err.Error())
					return
				}
				c.SSEvent("error", err.Error())
				return
			}

			// 导入完成
			data, _ := json.Marshal(result)
			c.SSEvent("done", string(data))
		})
	}
}

// getAgentManager 获取智能体管理器
func getAgentManager() interfaces.IAgentManager {
	return serverids.GetAgentManager()
}

// getConfig 获取配置
func getConfig() interfaces.IPowerClawConfig {
	return serverids.GetPowerClawConfig()
}

// formatFileSize 格式化文件大小
func formatFileSize(bytes int64) string {
	const (
		KB = 1024
		MB = KB * 1024
		GB = MB * 1024
	)

	switch {
	case bytes >= GB:
		return fmt.Sprintf("%.2f GB", float64(bytes)/float64(GB))
	case bytes >= MB:
		return fmt.Sprintf("%.2f MB", float64(bytes)/float64(MB))
	case bytes >= KB:
		return fmt.Sprintf("%.2f KB", float64(bytes)/float64(KB))
	default:
		return fmt.Sprintf("%d B", bytes)
	}
}

// sanitizeHeaderFileName 清理 Content-Disposition header 中的文件名
// 移除可能导致 header 注入或路径遍历的字符
func sanitizeHeaderFileName(name string) string {
	var result strings.Builder
	for _, r := range name {
		switch {
		case r == '\r' || r == '\n' || r == '"' || r == '\\':
			// 跳过 header 注入字符
			continue
		case r == '/' || r == ':' || r == '*' || r == '?' || r == '<' || r == '>' || r == '|':
			// 替换文件系统非法字符为下划线
			result.WriteRune('_')
		default:
			result.WriteRune(r)
		}
	}
	sanitized := result.String()
	if sanitized == "" {
		sanitized = "unnamed"
	}
	return sanitized
}
