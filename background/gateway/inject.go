package main

import (
	"context"
	"fmt"

	"github.com/firasdarwish/ore"

	"power-claw-bot/agents"
	"power-claw-bot/ai"
	"power-claw-bot/common/config"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/embed"
	"power-claw-bot/env"
	"power-claw-bot/execute"
	"power-claw-bot/gateway/managers"
	"power-claw-bot/import_and_export"
	"power-claw-bot/repositories"
	"power-claw-bot/hookers"
	"power-claw-bot/impls"
	"power-claw-bot/logger"
	"power-claw-bot/memory"
	"power-claw-bot/postgresql"
	"power-claw-bot/prompt/workflow"
	"power-claw-bot/rag"
	"power-claw-bot/sqlite"
	"power-claw-bot/tasks"
)

// registerServices 将所有接口实现注入到 ore 容器中。
// 注册顺序有依赖关系：IPowerClawConfig 必须最先注册，其次 ILogger，
// 再其次 IDatabase，后续服务才可依赖数据库。
func registerServices() {
	// 注册配置实现（IPowerClawConfig）
	impls.Register()

	// 注册日志实现（ILogger），依赖 IPowerClawConfig
	logger.Register()

	// 根据配置注册数据库实现（IDatabase）
	registerDatabase()

	// 注册环境管理器（IProcessEnvManager）
	env.Register()

	// 注册记忆管理服务
	memory.Register()

	// 注册智能体相关服务（IAgentManager、ISkillManager、IToolsManager）
	agents.Register()

	// 注册 AI 模型服务（IModel）
	ai.Register()

	// 注册知识库管理服务（IKnowledgeManager）
	rag.Register()

	// 注册文本嵌入服务（ITextEmbedding）
	embed.Register()

	// 注册提示词工作流服务
	workflow.Register()

	// 注册执行引擎服务（消息中间件、消息运行器等）
	execute.Register()

	// 注册定时任务管理器（ITaskManager）
	tasks.Register()

	// 注册钩子管理器（IHookManager）
	hookers.Register()

	// 注册导入导出服务（IImportAndExportService）
	import_and_export.Register()

	// 注册用户管理器
	ore.RegisterFunc[interfaces.IUserManager](ore.Singleton, func(ctx context.Context) (interfaces.IUserManager, context.Context) {
		userManager := managers.NewUserManager()
		return userManager, ctx
	})

	// 注册页面路由管理器
	ore.RegisterFunc[interfaces.IPageRouterManager](ore.Singleton, func(ctx context.Context) (interfaces.IPageRouterManager, context.Context) {
		pageRouterManager := managers.NewPageRouterManager()
		return pageRouterManager, ctx
	})
}

// registerDatabase 根据配置注册数据库实现并执行自动迁移
func registerDatabase() {
	cfg := serverids.GetPowerClawConfig()
	dbConfig := cfg.GetDatabaseConfig()

	fmt.Printf("[Gateway] 初始化数据库，类型: %s\n", dbConfig.Type)

	switch dbConfig.Type {
	case config.DatabaseTypeSQLite:
		sqlite.Register()
	case config.DatabaseTypePostgreSQL:
		postgresql.Register()
	default:
		panic(fmt.Sprintf("[Gateway] 不支持的数据库类型: %s", dbConfig.Type))
	}

	// 执行自动建表迁移
	if dbConfig.AutoMigrate {
		db := serverids.GetDataBase()
		if err := repositories.MigrateAll(db); err != nil {
			panic(fmt.Sprintf("[Gateway] 数据库迁移失败: %v", err))
		}
		fmt.Println("[Gateway] 数据库迁移完成")
	}
}
