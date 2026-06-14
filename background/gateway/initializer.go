package main

import (
	"fmt"

	"power-claw-bot/common/interfaces"
	"power-claw-bot/gateway/utils"

	serverids "power-claw-bot/common/serverIds"
)

// initializeModules 初始化所有模块
// 按照 TypeScript 原始项目的 startGateway 函数顺序执行初始化
func initializeModules() error {
	logger := serverids.GetLogger()

	// 1. 初始化环境管理器（非关键，失败不阻止启动）
	logger.Info("[Gateway] init environment...")
	envManager := serverids.GetProcessEnvManager()
	if envManager != nil {
		// Init() 方法不在接口中，使用类型断言
		if em, ok := envManager.(interface{ Init() error }); ok {
			if err := em.Init(); err != nil {
				logger.Error(fmt.Sprintf("[Gateway] 环境管理器初始化失败（非关键）: %v", err))
			}
		}
	}

	// 2. 加载工具到内存
	logger.Info("[Gateway] Loading tools...")
	toolsManager := serverids.GetToolsManager()
	if toolsManager != nil {
		if err := toolsManager.LoadToolsToMemory(); err != nil {
			logger.Error(fmt.Sprintf("[Gateway] 加载工具失败: %v", err))
			return err
		}
	}

	// 3. 加载智能体到内存
	logger.Info("[Gateway] Loading agents...")
	agentManager := serverids.GetAgentManager()
	if agentManager != nil {
		if err := agentManager.LoadAgentsToMemory(); err != nil {
			logger.Error(fmt.Sprintf("[Gateway] 加载智能体失败: %v", err))
			return err
		}
	}

	// 4. 加载技能到内存
	logger.Info("[Gateway] Loading skills...")
	skillManager := serverids.GetSkillManager()
	if skillManager != nil {
		if err := skillManager.LoadSkillsToMemory(); err != nil {
			logger.Error(fmt.Sprintf("[Gateway] 加载技能失败: %v", err))
			return err
		}
	}

	// 5. 初始化知识库（非关键，失败不阻止启动）
	logger.Info("[Gateway] init knowledge...")
	knowledgeManager := serverids.GetKnowledgeManager()
	if knowledgeManager != nil {
		// Init() 方法不在接口中，使用类型断言
		if km, ok := knowledgeManager.(interface{ Init() error }); ok {
			if err := km.Init(); err != nil {
				logger.Error(fmt.Sprintf("[Gateway] 知识库初始化失败（非关键）: %v", err))
			}
		}
	}

	// 6. 初始化文本嵌入服务（非关键，失败不阻止启动）
	logger.Info("[Gateway] init text embedding...")
	textEmbedding := serverids.GetTextEmbedding()
	if textEmbedding != nil {
		if err := textEmbedding.Initialize(); err != nil {
			logger.Error(fmt.Sprintf("[Gateway] 文本嵌入初始化失败（非关键）: %v", err))
		}
	}

	// 7. 加载用户到内存
	logger.Info("[Gateway] Loading users...")
	userManager := serverids.GetUserManager()
	if userManager != nil {
		if err := userManager.LoadUsersToMemory(); err != nil {
			logger.Error(fmt.Sprintf("[Gateway] 加载用户数据失败: %v", err))
			return err
		}
	}

	// 8. 初始化默认管理员
	logger.Info("[Gateway] init default admin...")
	if err := initDefaultAdmin(userManager); err != nil {
		logger.Error(fmt.Sprintf("[Gateway] 初始化默认管理员失败: %v", err))
		return err
	}

	// 9. 初始化定时任务管理器
	logger.Info("[Gateway] Initializing CronTaskManager...")
	taskManager := serverids.GetTaskManager()
	if taskManager != nil {
		if tm, ok := taskManager.(interface{ Initialize() error }); ok {
			if err := tm.Initialize(); err != nil {
				logger.Error(fmt.Sprintf("[Gateway] 定时任务管理器初始化失败（非关键）: %v", err))
			}
		}
	}

	// 10. 初始化消息钩子管理器
	logger.Info("[Gateway] Initializing MessageHookManager...")
	messageHookManager := serverids.GetMessageHookManager()
	if messageHookManager != nil {
		if err := messageHookManager.Initialize(); err != nil {
			logger.Error(fmt.Sprintf("[Gateway] 消息钩子管理器初始化失败（非关键）: %v", err))
		}
		logger.Info("[Gateway] MessageHookManager 初始化完成")
	} else {
		logger.Info("[Gateway] MessageHookManager 未初始化，跳过")
	}

	// 11. 初始化租户钩子管理器并设置认证函数
	logger.Info("[Gateway] Initializing TenantHookManager...")
	tenantHookManager := serverids.GetTenantHookManager()
	if tenantHookManager != nil {
		if err := tenantHookManager.Initialize(); err != nil {
			logger.Error(fmt.Sprintf("[Gateway] 租户钩子管理器初始化失败（非关键）: %v", err))
		}
		utils.TenantAuthFunc = func(token string) (interfaces.IUser, error) {
			return tenantHookManager.Authenticate(token, interfaces.IUser{})
		}
		logger.Info("[Gateway] TenantHookManager 初始化完成，认证函数已设置")
	} else {
		logger.Info("[Gateway] TenantHookManager 未初始化，跳过设置")
	}

	logger.Info("[Gateway] All resources loaded successfully")
	return nil
}

// initDefaultAdmin 初始化默认管理员账户
// 如果没有管理员账户，创建一个默认的 admin 账户
func initDefaultAdmin(userManager interfaces.IUserManager) error {
	if userManager == nil {
		return nil
	}

	// 检查是否已存在管理员
	users := userManager.GetUsers()
	for _, user := range users {
		if user.Role == "admin" {
			// 已存在管理员，无需创建
			return nil
		}
	}

	// 创建默认管理员
	passwordHash, err := utils.HashPassword("123456")
	if err != nil {
		return fmt.Errorf("哈希默认管理员密码失败: %w", err)
	}

	_, err = userManager.CreateUser(interfaces.IUser{
		Username:     "admin",
		PasswordHash: passwordHash,
		Role:         "admin",
		IsEnabled:    true,
	})

	if err != nil {
		return fmt.Errorf("创建默认管理员失败: %w", err)
	}

	return nil
}
