package routes

import (
	"net"
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/middleware"
	"power-claw-bot/gateway/utils"
	"strings"

	"github.com/gin-gonic/gin"
)

// RegisterUserRoutes 注册用户相关路由
func RegisterUserRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	userRouter := router.Group("/users")
	{
		// 用户注册
		userRouter.POST("/register", func(c *gin.Context) {
			var req struct {
				Username string `json:"username" binding:"required,min=3,max=30"`
				Password string `json:"password" binding:"required,min=6"`
				Role     string `json:"role"`
			}

			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 检查注册白名单
			powerClawConfig := serverids.GetPowerClawConfig()
			if powerClawConfig != nil {
				whitelist := powerClawConfig.GetRegistrationWhitelist()
				if whitelist.Enabled {
					clientIP := c.ClientIP()
					if !isIPInWhitelist(clientIP, whitelist.Entries) {
						c.JSON(http.StatusForbidden, gin.H{
							"success": false,
							"error":   "注册被拒绝: 当前 IP 不在白名单中",
						})
						return
					}
				}
			}

			// 验证用户名格式
			if !isValidUsername(req.Username) {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "用户名只能包含字母、数字、下划线和连字符",
				})
				return
			}

			// 设置默认角色
			if req.Role == "" {
				req.Role = "user"
			}

			// 验证角色
			if req.Role != "admin" && req.Role != "user" && req.Role != "tenant" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "角色必须是 admin、user 或 tenant",
				})
				return
			}

			// 获取用户管理器
			userManager := serverids.GetUserManager()
			// 检查用户名是否已存在
			existingUser, _ := userManager.GetUser(req.Username)
			if existingUser != nil {
				c.JSON(http.StatusConflict, gin.H{
					"success": false,
					"error":   "用户名已存在",
				})
				return
			}

			// 哈希密码
			passwordHash, err := utils.HashPassword(req.Password)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "密码哈希失败",
				})
				return
			}

			// 创建用户
			newUser, err := userManager.CreateUser(interfaces.IUser{
				Username:     req.Username,
				PasswordHash: passwordHash,
				Role:         req.Role,
				IsEnabled:    true,
			})

			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建用户失败: " + err.Error(),
				})
				return
			}

			if logger != nil {
				logger.Info("[UserRoute] 用户 " + req.Username + " 注册成功")
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "用户注册成功",
				"data": gin.H{
					"id":        newUser.Id,
					"username":  newUser.Username,
					"role":      newUser.Role,
					"agent":     newUser.Agent,
					"agentType": getAgentTypeWithDefault(newUser.AgentType),
					"createdAt": newUser.CreatedAt,
				},
			})
		})

		// 用户登录
		userRouter.POST("/login", func(c *gin.Context) {
			var req struct {
				Username string `json:"username" binding:"required"`
				Password string `json:"password" binding:"required"`
			}

			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效",
				})
				return
			}

			userManager := serverids.GetUserManager()
			// 获取用户
			user, _ := userManager.GetUser(req.Username)
			if user == nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户名或密码错误",
				})
				return
			}

			// 检查用户是否被禁用
			if !user.IsEnabled {
				c.JSON(http.StatusForbidden, gin.H{
					"success": false,
					"error":   "用户账号已被禁用",
				})
				return
			}

			// 验证密码
			valid, _ := userManager.VerifyPassword(req.Username, req.Password)
			if !valid {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户名或密码错误",
				})
				return
			}

			// 生成 token
			tokens, err := utils.GenerateTokenPair(user.Id, user.Username, user.Role)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "生成令牌失败",
				})
				return
			}

			if logger != nil {
				logger.Info("[UserRoute] 用户 " + req.Username + " 登录成功")
			}

			// logger.Info("[UserRoute] AccessToken " + tokens.AccessToken)
			// logger.Info("[UserRoute] RefreshToken " + tokens.RefreshToken)
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "用户登录成功",
				"data": gin.H{
					"user": gin.H{
						"id":        user.Id,
						"username":  user.Username,
						"role":      user.Role,
						"agent":     user.Agent,
						"agentType": getAgentTypeWithDefault(user.AgentType),
					},
					"accessToken":  tokens.AccessToken,
					"refreshToken": tokens.RefreshToken,
				},
			})
		})

		// 租户登录
		userRouter.POST("/tenant-login", func(c *gin.Context) {
			var req struct {
				TenantId  string `json:"tenantId"`
				Agent     string `json:"agent"`
				AgentType string `json:"agentType"`
			}

			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 验证 agentType
			if req.AgentType != "" && req.AgentType != "agent" && req.AgentType != "group" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "agentType 必须是 agent 或 group",
				})
				return
			}

			// 当 agent 和 agentType 都不为空时，验证智能体/组是否存在
			if req.Agent != "" && req.AgentType != "" {
				agentManager := serverids.GetAgentManager()
				if agentManager == nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "智能体管理器未初始化",
					})
					return
				}

				switch req.AgentType {
				case "agent":
					agent := agentManager.GetAgent(req.Agent)
					if agent == nil {
						c.JSON(http.StatusBadRequest, gin.H{
							"success": false,
							"error":   "指定的智能体不存在: " + req.Agent,
						})
						return
					}
				case "group":
					group := agentManager.GetGroup(req.Agent)
					if group == nil {
						c.JSON(http.StatusBadRequest, gin.H{
							"success": false,
							"error":   "指定的智能体组不存在: " + req.Agent,
						})
						return
					}
				}
			}

			// 从请求头获取 token
			token := middleware.GetTokenFromRequest(c)
			if token == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "请求头中缺少 token",
				})
				return
			}

			// 获取租户钩子管理器
			tenantHookManager := serverids.GetTenantHookManager()
			if tenantHookManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "租户钩子管理器未初始化",
				})
				return
			}

			// 调用钩子进行认证
			authenticatedUser, err := tenantHookManager.Authenticate(token, interfaces.IUser{
				TenantId: req.TenantId,
			})
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "认证失败: " + err.Error(),
				})
				return
			}

			// 使用认证返回的用户名
			tenantName := authenticatedUser.Username
			if tenantName == "" {
				// 如果钩子没有返回用户名，使用 ID 作为用户名
				tenantName = "tenant_" + authenticatedUser.Id
			}

			// 验证租户名格式
			if !isValidTenantName(tenantName) {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "租户名格式无效: " + tenantName,
				})
				return
			}

			userManager := serverids.GetUserManager()
			// 尝试获取已存在的租户
			user, _ := userManager.GetUser(tenantName)
			if user != nil {
				// 验证租户角色
				if user.Role != "tenant" {
					c.JSON(http.StatusForbidden, gin.H{
						"success": false,
						"error":   "用户不是租户, 改名称已经被本地注册!",
					})
					return
				}

				// 检查租户是否被禁用
				if !user.IsEnabled {
					c.JSON(http.StatusForbidden, gin.H{
						"success": false,
						"error":   "租户账号已被禁用",
					})
					return
				}

				// 更新 TenantId
				user.TenantId = authenticatedUser.TenantId

				// 当 agent 和 agentType 都不为空时，更新用户绑定的智能体
				if req.Agent != "" && req.AgentType != "" {
					user.Agent = req.Agent
					user.AgentType = req.AgentType
				}

				_, err := userManager.UpdateUser(*user)
				if err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "更新租户信息失败",
					})
					return
				}

				if logger != nil {
					logger.Info("[UserRoute] 更新租户 TenantId: " + tenantName + " -> " + req.TenantId)
					if req.Agent != "" && req.AgentType != "" {
						logger.Info("[UserRoute] 更新租户 Agent 绑定: " + tenantName + " -> " + req.Agent + " (" + req.AgentType + ")")
					}
				}
			} else {
				// 创建新租户，使用默认密码
				if logger != nil {
					logger.Info("[UserRoute] 创建新租户: " + tenantName)
				}

				// 使用默认密码 qwer123456__
				defaultPassword := "qwer123456__"
				passwordHash, err := utils.HashPassword(defaultPassword)
				if err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "密码哈希失败",
					})
					return
				}

				user, err = userManager.CreateUser(interfaces.IUser{
					Username:     tenantName,
					PasswordHash: passwordHash,
					Role:         "tenant",
					IsEnabled:    true,
					TenantId:     req.TenantId,
					Agent:        req.Agent,
					AgentType:    req.AgentType,
				})

				if err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "创建租户失败",
					})
					return
				}
			}

			// 保存 token 到缓存（默认 10 分钟过期）
			tokenCache := utils.GetTokenCache()
			tokenCache.Set(token, *user)

			if logger != nil {
				logger.Info("[UserRoute] 租户 " + tenantName + " 登录成功，token 已缓存")
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"id":        user.Id,
					"username":  user.Username,
					"role":      user.Role,
					"agent":     user.Agent,
					"agentType": getAgentTypeWithDefault(user.AgentType),
					"tenantId":  req.TenantId,
				},
				"message": "租户登录成功",
			})
		})

		// 刷新访问令牌
		userRouter.POST("/refresh", func(c *gin.Context) {
			var req struct {
				RefreshToken string `json:"refreshToken" binding:"required"`
			}

			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效",
				})
				return
			}

			// 验证 refresh token
			payload, err := utils.VerifyToken(req.RefreshToken)
			if err != nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "无效或过期的刷新令牌",
				})
				return
			}

			// 生成新的 token 对
			tokens, err := utils.GenerateTokenPair(payload.UserId, payload.Username, payload.Role)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "生成令牌失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "令牌刷新成功",
				"data": gin.H{
					"accessToken":  tokens.AccessToken,
					"refreshToken": tokens.RefreshToken,
				},
			})
		})

		// 退出登录
		userRouter.POST("/logout", func(c *gin.Context) {
			// 尝试验证 token 用于日志记录
			authHeader := c.GetHeader("Authorization")
			token := ""
			if strings.HasPrefix(authHeader, "Bearer ") {
				token = strings.TrimPrefix(authHeader, "Bearer ")
			}

			username := "unknown"
			if token != "" {
				payload, err := utils.VerifyToken(token)
				if err == nil {
					username = payload.Username
				}
			}

			if logger != nil {
				logger.Info("[UserRoute] 用户 " + username + " 退出登录")
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "用户退出登录成功",
			})
		})

		// 获取当前用户信息
		userRouter.GET("/me", middleware.AuthenticateToken(), func(c *gin.Context) {
			userManager := serverids.GetUserManager()
			// 从中间件获取认证用户信息
			authUser := middleware.GetAuthUser(c)
			if authUser == nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "未授权",
				})
				return
			}

			user, err := userManager.GetUserById(authUser.UserId)
			if err != nil || user == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "用户不存在",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"id":        user.Id,
					"username":  user.Username,
					"role":      user.Role,
					"agent":     user.Agent,
					"agentType": getAgentTypeWithDefault(user.AgentType),
					"isEnabled": user.IsEnabled,
					"createdAt": user.CreatedAt,
					"updatedAt": user.UpdatedAt,
				},
			})
		})

		// 更新当前用户信息
		userRouter.PUT("/me", middleware.AuthenticateToken(), func(c *gin.Context) {
			var req struct {
				Password string `json:"password"`
			}

			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效",
				})
				return
			}

			if req.Password != "" && len(req.Password) < 6 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "密码长度不能少于6位",
				})
				return
			}

			userManager := serverids.GetUserManager()
			// 从中间件获取认证用户信息
			authUser := middleware.GetAuthUser(c)
			if authUser == nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "未授权",
				})
				return
			}

			username := authUser.Username

			// 更新密码
			if req.Password != "" {
				if err := userManager.UpdatePassword(username, req.Password); err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "更新密码失败",
					})
					return
				}
				if logger != nil {
					logger.Info("[UserRoute] 密码已更新: " + username)
				}
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "用户信息更新成功",
			})
		})

		// 更新当前用户的默认智能体
		userRouter.PUT("/me/agent", middleware.AuthenticateToken(), func(c *gin.Context) {
			var req struct {
				Agent     string `json:"agent"`
				AgentType string `json:"agentType"`
			}

			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效",
				})
				return
			}

			// 验证 agentType
			if req.AgentType != "" && req.AgentType != "agent" && req.AgentType != "group" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "agentType 必须是 agent 或 group",
				})
				return
			}

			userManager := serverids.GetUserManager()
			// 从中间件获取认证用户信息
			authUser := middleware.GetAuthUser(c)
			if authUser == nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "未授权",
				})
				return
			}

			// 获取用户信息
			user, err := userManager.GetUserById(authUser.UserId)
			if err != nil || user == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "用户不存在",
				})
				return
			}

			// 更新 agent 和 agentType 字段
			user.Agent = req.Agent
			if req.AgentType != "" {
				user.AgentType = req.AgentType
			} else if req.Agent != "" && user.AgentType == "" {
				// 如果设置了 agent 但没有 agentType，默认使用 "agent"
				user.AgentType = "agent"
			}
			updatedUser, err := userManager.UpdateUser(*user)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "更新默认智能体失败",
				})
				return
			}

			if logger != nil {
				logger.Info("[UserRoute] 用户 " + user.Username + " 更新默认智能体: " + req.Agent + " (类型: " + getAgentTypeWithDefault(updatedUser.AgentType) + ")")
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "默认智能体更新成功",
				"data": gin.H{
					"id":        updatedUser.Id,
					"username":  updatedUser.Username,
					"role":      updatedUser.Role,
					"agent":     updatedUser.Agent,
					"agentType": getAgentTypeWithDefault(updatedUser.AgentType),
				},
			})
		})

		// 修改密码
		userRouter.POST("/change-password", middleware.AuthenticateToken(), func(c *gin.Context) {
			var req struct {
				OldPassword string `json:"oldPassword" binding:"required,min=6"`
				NewPassword string `json:"newPassword" binding:"required,min=6"`
			}

			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 从中间件获取认证用户信息
			authUser := middleware.GetAuthUser(c)
			if authUser == nil {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "未授权",
				})
				return
			}

			userManager := serverids.GetUserManager()

			// 验证旧密码
			valid, _ := userManager.VerifyPassword(authUser.Username, req.OldPassword)
			if !valid {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "当前密码错误",
				})
				return
			}

			// 更新密码
			if err := userManager.UpdatePassword(authUser.Username, req.NewPassword); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "修改密码失败: " + err.Error(),
				})
				return
			}

			if logger != nil {
				logger.Info("[UserRoute] 用户 " + authUser.Username + " 修改密码成功")
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "密码修改成功",
			})
		})

		// 获取所有用户列表（管理员权限）
		userRouter.GET("/", middleware.AuthenticateToken(), middleware.RequireAdmin(), func(c *gin.Context) {
			userManager := serverids.GetUserManager()
			users := userManager.GetUsers()
			userList := make([]gin.H, 0, len(users))
			for _, u := range users {
				userList = append(userList, gin.H{
					"id":        u.Id,
					"username":  u.Username,
					"role":      u.Role,
					"isEnabled": u.IsEnabled,
					"agent":     u.Agent,
					"agentType": getAgentTypeWithDefault(u.AgentType),
					"createdAt": u.CreatedAt,
					"updatedAt": u.UpdatedAt,
				})
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    userList,
			})
		})

		// 更新用户的 Agent 绑定（管理员权限）
		userRouter.PUT("/:userId/agent", middleware.AuthenticateToken(), middleware.RequireAdmin(), func(c *gin.Context) {
			userId := c.Param("userId")

			var req struct {
				Agent     string `json:"agent"`
				AgentType string `json:"agentType"`
			}

			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效",
				})
				return
			}

			// 验证 agentType
			if req.AgentType != "" && req.AgentType != "agent" && req.AgentType != "group" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "agentType 必须是 agent 或 group",
				})
				return
			}

			userManager := serverids.GetUserManager()
			user, err := userManager.GetUserById(userId)
			if err != nil || user == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "用户不存在",
				})
				return
			}

			// 更新 agent 和 agentType 字段
			user.Agent = req.Agent
			if req.AgentType != "" {
				user.AgentType = req.AgentType
			} else if req.Agent != "" && user.AgentType == "" {
				// 如果设置了 agent 但没有 agentType，默认使用 "agent"
				user.AgentType = "agent"
			}
			updatedUser, err := userManager.UpdateUser(*user)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "更新用户失败",
				})
				return
			}

			if logger != nil {
				logger.Info("[UserRoute] 已更新用户 " + user.Username + " 的 Agent 绑定: " + req.Agent + " (类型: " + getAgentTypeWithDefault(updatedUser.AgentType) + ")")
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "用户 Agent 绑定更新成功",
				"data": gin.H{
					"id":        updatedUser.Id,
					"username":  updatedUser.Username,
					"role":      updatedUser.Role,
					"agent":     updatedUser.Agent,
					"agentType": getAgentTypeWithDefault(updatedUser.AgentType),
				},
			})
		})
	}
}

// getAgentTypeWithDefault 获取绑定类型，如果为空则返回默认值 "agent"
func getAgentTypeWithDefault(agentType string) string {
	if agentType == "" {
		return "agent"
	}
	return agentType
}

// isValidUsername 验证用户名格式
func isValidUsername(username string) bool {
	if len(username) < 3 || len(username) > 30 {
		return false
	}
	for _, c := range username {
		if !((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_' || c == '-') {
			return false
		}
	}
	return true
}

// isValidTenantName 验证租户名格式（支持中文、字母、数字、下划线）
func isValidTenantName(name string) bool {
	if len(name) < 1 || len(name) > 30 {
		return false
	}
	for _, c := range name {
		// 允许中文、字母、数字、下划线
		if !((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_' || c >= 0x4E00 && c <= 0x9FFF) {
			return false
		}
	}
	return true
}

// isIPInWhitelist 检查 IP 是否在白名单中（支持 IP 地址和域名）
func isIPInWhitelist(clientIP string, whitelist []string) bool {
	// 清理 IP 地址（去除端口）
	host, _, err := net.SplitHostPort(clientIP)
	if err != nil {
		host = clientIP
	}

	for _, entry := range whitelist {
		// 直接匹配 IP
		if host == entry {
			return true
		}
		// 解析域名对应的 IP 并匹配
		ips, err := net.LookupIP(entry)
		if err != nil {
			continue
		}
		for _, ip := range ips {
			if host == ip.String() {
				return true
			}
		}
	}
	return false
}
