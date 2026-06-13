package gateway

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/coding_agent_gateway/service"
	"power-claw-bot/common/interfaces"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// isTemplateFile 检查文件是否是模板文件（.rar 或 .zip）
func isTemplateFile(filename string) bool {
	ext := strings.ToLower(filepath.Ext(filename))
	return ext == ".rar" || ext == ".zip"
}

// RegisterCodingAgentRoutes 注册 coding agent 相关路由
func RegisterCodingAgentRoutes(router *gin.RouterGroup, logger interfaces.ILogger, gitSvc service.IGitService, sessionSvc *service.SessionService, templateSvc *service.TemplateService, userSvc *service.UserService, previewSvc *service.PreviewService, projectSvc *service.ProjectService, appSvc *service.ApplicationService) {
	agentRouter := router.Group("/coding-agent")

	// 辅助函数：从 sessionId 获取工作空间路径
	getWorkspacePath := func(sessionId string) (string, error) {
		workspace := sessionSvc.GetWorkspaceFromCache(sessionId)
		if workspace == nil {
			return "", fmt.Errorf("会话 %s 的工作空间信息未初始化，请先调用 /session/init", sessionId)
		}
		return workspace.WorkspaceDir, nil
	}

	// 辅助函数：从请求中获取 token 并获取用户信息
	getUserIdFromToken := func(c *gin.Context) (string, error) {
		token := c.GetHeader("Authorization")
		if token == "" {
			return "", fmt.Errorf("未提供 Authorization 头")
		}
		// 去掉 Bearer 前缀
		if len(token) > 7 && token[:7] == "Bearer " {
			token = token[7:]
		}

		// 使用 UserService 获取用户信息（带缓存）
		userInfo, err := userSvc.GetUserInfoByToken(token)
		if err != nil {
			return "", fmt.Errorf("获取用户信息失败: %w", err)
		}
		return userInfo.UserId, nil
	}

	{
		// ==================== 用户认证相关路由 ====================

		// 登录接口（转发到 gateway）
		agentRouter.POST("/auth/login", func(c *gin.Context) {
			// 读取请求体
			body, err := io.ReadAll(c.Request.Body)
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "读取请求体失败: " + err.Error(),
				})
				return
			}

			// 转发到 gateway 登录接口
			cfg := config.Get()
			loginURL := fmt.Sprintf("%s/users/login", cfg.GatewayBaseURL)

			req, err := http.NewRequest("POST", loginURL, strings.NewReader(string(body)))
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建请求失败: " + err.Error(),
				})
				return
			}
			req.Header.Set("Content-Type", "application/json")

			client := &http.Client{Timeout: 10 * time.Second}
			resp, err := client.Do(req)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "请求 gateway 失败: " + err.Error(),
				})
				return
			}
			defer resp.Body.Close()

			// 读取响应
			respBody, err := io.ReadAll(resp.Body)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "读取响应失败: " + err.Error(),
				})
				return
			}

			// 登录成功后，获取用户信息并保存到本地数据库
			if resp.StatusCode == http.StatusOK {
				// 解析登录响应获取 token
				var loginResult struct {
					Success bool `json:"success"`
					Data    struct {
						AccessToken string `json:"accessToken"`
						User        struct {
							Id       string `json:"id"`
							Username string `json:"username"`
							Role     string `json:"role"`
						} `json:"user"`
					} `json:"data"`
				}
				if err := json.Unmarshal(respBody, &loginResult); err == nil && loginResult.Success {
					// 保存用户信息到本地数据库
					go func() {
						if _, err := userSvc.GetUserInfoByToken(loginResult.Data.AccessToken); err != nil {
							logger.Error(fmt.Sprintf("[Auth] 同步用户信息失败: %v", err))
						}
					}()
				}
			}

			// 返回 gateway 的响应
			c.Data(resp.StatusCode, "application/json", respBody)
		})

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

		// ==================== 模板（Template）相关路由 ====================

		// 上传模板
		agentRouter.POST("/template/upload", func(c *gin.Context) {
			// 从 token 获取用户 ID
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			// 获取上传的文件
			file, header, err := c.Request.FormFile("file")
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "获取上传文件失败: " + err.Error(),
				})
				return
			}
			defer file.Close()

			// 检查文件扩展名
			if !isTemplateFile(header.Filename) {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "只支持 .rar 或 .zip 格式的模板文件",
				})
				return
			}

			// 获取备注
			remark := c.PostForm("remark")

			// 保存模板
			if err := templateSvc.SaveTemplate(userId, header.Filename, remark, file); err != nil {
				logger.Error(fmt.Sprintf("[CodingAgentRoutes] 保存模板失败: %v", err))
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存模板失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "模板上传成功",
			})
		})

		// 获取用户模板列表
		agentRouter.GET("/templates", func(c *gin.Context) {
			// 从 token 获取用户 ID
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			templates, err := templateSvc.ListTemplates(userId)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取模板列表失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    templates,
			})
		})

		// 删除用户模板
		agentRouter.DELETE("/template", func(c *gin.Context) {
			// 从 token 获取用户 ID
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			fileName := c.Query("fileName")
			if fileName == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "fileName 参数不能为空",
				})
				return
			}

			if err := templateSvc.DeleteTemplate(userId, fileName); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除模板失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "模板已删除",
			})
		})

		// ==================== 用户（User）相关路由 ====================

		// 获取用户信息
		agentRouter.GET("/user", func(c *gin.Context) {
			userId := c.Query("userId")
			if userId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "userId 参数不能为空",
				})
				return
			}

			// 获取或创建用户
			user, err := userSvc.GetOrCreateUser(userId)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取用户信息失败: " + err.Error(),
				})
				return
			}
			// 更新活跃时间
			userSvc.UpdateUserActive(userId)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    user,
			})
		})

		// ==================== 预览（Preview）相关路由 ====================

		// 获取预览地址
		agentRouter.GET("/preview", func(c *gin.Context) {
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

			// 获取或创建预览
			preview, err := previewSvc.GetOrCreatePreview(sessionId, workspacePath)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取预览地址失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    preview,
			})
		})

		// 删除预览
		agentRouter.DELETE("/preview", func(c *gin.Context) {
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId 参数不能为空",
				})
				return
			}

			previewSvc.DeletePreview(sessionId)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "预览已删除",
			})
		})

		// 构建项目
		agentRouter.POST("/build", func(c *gin.Context) {
			var req struct {
				SessionId      string `json:"sessionId" binding:"required"`
				PackageManager string `json:"packageManager"`
			}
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

			// 如果未指定包管理器，从用户配置获取
			packageManager := req.PackageManager
			if packageManager == "" {
				// 默认使用 bun
				packageManager = "bun"
			}

			// 执行构建
			if err := templateSvc.BuildProjectForSession(workspacePath, packageManager); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "构建失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "构建成功",
			})
		})

		// 检查工作空间初始化状态
		agentRouter.GET("/workspace/init-status", func(c *gin.Context) {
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
				// 会话未初始化，返回未初始化状态
				c.JSON(http.StatusOK, gin.H{
					"success": true,
					"data": models.WorkspaceInitStatus{
						IsInited:       false,
						HasRunningTask: false,
					},
				})
				return
			}

			status := templateSvc.GetWorkspaceInitStatus(sessionId, workspacePath)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    status,
			})
		})

		// 启动工作空间初始化任务
		agentRouter.POST("/workspace/init", func(c *gin.Context) {
			// 从 token 获取用户 ID
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			var req struct {
				SessionId string `json:"sessionId" binding:"required"`
			}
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

			// 启动初始化任务
			if err := templateSvc.StartInitTask(req.SessionId, userId, workspacePath); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			c.JSON(http.StatusAccepted, gin.H{
				"success": true,
				"message": "初始化任务已启动",
				"data": gin.H{
					"taskId": req.SessionId,
				},
			})
		})

		// SSE 方式启动工作空间初始化（流式推送步骤进度）
		agentRouter.GET("/workspace/init-sse", func(c *gin.Context) {
			// 从 query 参数或 Header 获取 token（EventSource 不支持自定义 Header）
			token := c.Query("token")
			if token == "" {
				token = c.GetHeader("Authorization")
				if len(token) > 7 && token[:7] == "Bearer " {
					token = token[7:]
				}
			}
			if token == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "未提供认证 token",
				})
				return
			}

			userInfo, err := userSvc.GetUserInfoByToken(token)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}
			userId := userInfo.UserId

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

			// 设置 SSE 响应头
			c.Header("Content-Type", "text/event-stream")
			c.Header("Cache-Control", "no-cache")
			c.Header("Connection", "keep-alive")
			c.Header("Access-Control-Allow-Origin", "*")
			c.Header("X-Accel-Buffering", "no")

			// 创建事件通道
			stepCh := make(chan service.InitStepEvent, 50)

			// 启动初始化任务，通过回调推送步骤事件
			if err := templateSvc.RunInitTaskWithSSE(sessionId, userId, workspacePath, func(event service.InitStepEvent) {
				stepCh <- event
			}); err != nil {
				// 启动失败，发送错误事件后返回
				errEvent := service.InitStepEvent{
					Step:    "启动",
					Status:  "failed",
					Error:   err.Error(),
				}
				data, _ := json.Marshal(errEvent)
				fmt.Fprintf(c.Writer, "event: error\ndata: %s\n\n", data)
				c.Writer.Flush()
				return
			}

			// 流式推送步骤事件
			c.Stream(func(w io.Writer) bool {
				select {
				case event, ok := <-stepCh:
					if !ok {
						return false
					}
					data, _ := json.Marshal(event)
					fmt.Fprintf(w, "event: step\ndata: %s\n\n", data)

					// 如果是最终完成或失败，发送 done 事件
					if event.Step == "完成初始化" && (event.Status == "completed" || event.Status == "failed") {
						fmt.Fprintf(w, "event: done\ndata: %s\n\n", data)
						return false
					}
					return true
				case <-c.Request.Context().Done():
					return false
				}
			})
		})

		// 获取初始化任务状态
		agentRouter.GET("/workspace/init-task", func(c *gin.Context) {
			sessionId := c.Query("sessionId")
			if sessionId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "sessionId 参数不能为空",
				})
				return
			}

			status := templateSvc.GetInitStatus(sessionId)
			if status == nil {
				c.JSON(http.StatusOK, gin.H{
					"success": true,
					"data":    nil,
					"message": "没有找到初始化任务",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    status,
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
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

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

			// 获取应用信息，获取仓库名称
			repoName := req.SessionId // 默认使用 sessionId 作为仓库名
			app, _ := appSvc.GetApplicationBySessionId(req.SessionId)
			if app != nil && app.RepoName != "" {
				repoName = app.RepoName
			}

			// 1. 检查是否已初始化 git 仓库，如果没有则初始化
			if _, err := os.Stat(filepath.Join(workspacePath, ".git")); os.IsNotExist(err) {
				logger.Info("[CodingAgentRoutes] Git 仓库未初始化，开始初始化: sessionId=" + req.SessionId)
				if initErr := gitSvc.InitWorkspace(workspacePath, repoName); initErr != nil {
					logger.Error("[CodingAgentRoutes] 初始化仓库失败: " + initErr.Error())
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "初始化仓库失败: " + initErr.Error(),
					})
					return
				}
			}

			// 2. 检查是否有远程仓库，如果没有则创建
			remoteURL, _ := gitSvc.GetRemoteURL(workspacePath)
			if remoteURL == "" {
				logger.Info("[CodingAgentRoutes] 远程仓库未配置，开始创建: repoName=" + repoName)
				if initErr := gitSvc.InitWorkspace(workspacePath, repoName); initErr != nil {
					logger.Error("[CodingAgentRoutes] 创建远程仓库失败: " + initErr.Error())
					// 创建远程仓库失败不阻塞本地提交
				}
			}

			// 3. 检查是否有未提交的更改
			hasChanges, err := gitSvc.HasChanges(workspacePath)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "检查变更状态失败: " + err.Error(),
				})
				return
			}

			// 4. 如果有更改则提交并推送，如果没有更改则只推送
			if hasChanges {
				if err := gitSvc.CommitAndPush(workspacePath, req.Message); err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "提交失败: " + err.Error(),
					})
					return
				}
			} else {
				// 没有更改，尝试直接推送（可能有未推送的提交）
				if err := gitSvc.Push(workspacePath); err != nil {
					logger.Warn("[CodingAgentRoutes] 推送失败（可能没有未推送的提交）: " + err.Error())
				}
			}

			_ = userId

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
				// git log 失败可能是没有提交记录，返回空数组
				logger.Warn(fmt.Sprintf("[CodingAgentRoutes] 获取提交历史失败（可能是空仓库）: %v", err))
				c.JSON(http.StatusOK, gin.H{
					"success": true,
					"data":    []interface{}{},
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    history,
			})
		})

		// 推送本地提交到远程
		agentRouter.POST("/history/push", func(c *gin.Context) {
			var req struct {
				SessionId string `json:"sessionId" binding:"required"`
			}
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

			// 获取应用信息，获取仓库名称
			repoName := req.SessionId // 默认使用 sessionId 作为仓库名
			app, _ := appSvc.GetApplicationBySessionId(req.SessionId)
			if app != nil && app.RepoName != "" {
				repoName = app.RepoName
			}

			// 检查是否有远程仓库，如果没有则先初始化
			remoteURL, _ := gitSvc.GetRemoteURL(workspacePath)
			if remoteURL == "" {
				logger.Info("[CodingAgentRoutes] 远程仓库未配置，开始初始化: repoName=" + repoName)
				if initErr := gitSvc.InitWorkspace(workspacePath, repoName); initErr != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "初始化远程仓库失败: " + initErr.Error(),
					})
					return
				}
			}

			// 推送
			if err := gitSvc.Push(workspacePath); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "推送失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "推送成功",
			})
		})

		// ==================== 项目（Project）相关路由 ====================

		// 获取用户项目列表
		agentRouter.GET("/projects", func(c *gin.Context) {
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			projects, err := projectSvc.ListProjects(userId)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取项目列表失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    projects,
			})
		})

		// 创建项目
		agentRouter.POST("/projects", func(c *gin.Context) {
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			var req models.CreateProjectRequest
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			project, err := projectSvc.CreateProject(userId, req.Name, req.Description)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建项目失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"data":    project,
			})
		})

		// 获取项目详情
		agentRouter.GET("/projects/:projectId", func(c *gin.Context) {
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			projectId := c.Param("projectId")
			project, err := projectSvc.GetProject(userId, projectId)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取项目详情失败: " + err.Error(),
				})
				return
			}
			if project == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "项目不存在",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    project,
			})
		})

		// 更新项目
		agentRouter.PUT("/projects/:projectId", func(c *gin.Context) {
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			projectId := c.Param("projectId")
			var req models.UpdateProjectRequest
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			project, err := projectSvc.UpdateProject(userId, projectId, req.Name, req.Description)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "更新项目失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    project,
			})
		})

		// 删除项目
		agentRouter.DELETE("/projects/:projectId", func(c *gin.Context) {
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			projectId := c.Param("projectId")
			force := c.Query("force") == "true"

			if err := projectSvc.DeleteProject(userId, projectId, force); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除项目失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "项目已删除",
			})
		})

		// ==================== 应用（Application）相关路由 ====================

		// 获取项目下的应用列表
		agentRouter.GET("/projects/:projectId/apps", func(c *gin.Context) {
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			projectId := c.Param("projectId")
			apps, err := appSvc.ListApplications(userId, projectId)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取应用列表失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    apps,
			})
		})

		// 创建应用
		agentRouter.POST("/projects/:projectId/apps", func(c *gin.Context) {
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			// 获取 token（用于调用 gateway 创建会话）
			token := c.GetHeader("Authorization")
			if len(token) > 7 && token[:7] == "Bearer " {
				token = token[7:]
			}

			projectId := c.Param("projectId")
			var req models.CreateApplicationRequest
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 获取用户信息
			userInfo, _ := userSvc.GetUserInfoByToken(token)
			username := ""
			if userInfo != nil {
				username = userInfo.Username
			}

			// 获取项目信息
			project, _ := projectSvc.GetProject(userId, projectId)
			projectName := ""
			if project != nil {
				projectName = project.Name
			}

			app, err := appSvc.CreateApplication(userId, projectId, username, projectName, req.Name, req.Remark, token)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建应用失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"data":    app,
			})
		})

		// 删除应用
		agentRouter.DELETE("/projects/:projectId/apps/:appId", func(c *gin.Context) {
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			appId := c.Param("appId")
			if err := appSvc.DeleteApplication(userId, appId); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除应用失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "应用已删除",
			})
		})

		// 更新 Token 用量
		agentRouter.PATCH("/projects/:projectId/apps/:appId/token-usage", func(c *gin.Context) {
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			appId := c.Param("appId")
			var req models.UpdateTokenUsageRequest
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if err := appSvc.UpdateTokenUsage(userId, appId, req.TokenUsage); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "更新 Token 用量失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "Token 用量已更新",
			})
		})

		// ==================== 统计（Stats）相关路由 ====================

		// 获取用户统计数据
		agentRouter.GET("/stats", func(c *gin.Context) {
			userId, err := getUserIdFromToken(c)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			// 获取 Token 总用量
			totalTokenUsage, err := appSvc.SumTokenUsage(userId)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取 Token 统计失败: " + err.Error(),
				})
				return
			}

			// 获取最近活跃
			recentActivity, err := appSvc.GetRecentActivity(userId, 5)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取最近活跃失败: " + err.Error(),
				})
				return
			}

			// 获取项目数
			projectCount, err := projectSvc.CountProjects(userId)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取项目数失败: " + err.Error(),
				})
				return
			}

			// 获取应用数
			appCount, err := appSvc.CountApplications(userId)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取应用数失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": models.StatsResponse{
					TotalTokenUsage: totalTokenUsage,
					RecentActivity:  recentActivity,
					ProjectCount:    projectCount,
					AppCount:        appCount,
				},
			})
		})
	}
}
