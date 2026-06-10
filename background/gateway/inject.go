package main

import (
	"context"
	"power-claw-bot/ai"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/embed"
	"power-claw-bot/env"
	"power-claw-bot/execute"
	"power-claw-bot/gateway/managers"
	"power-claw-bot/gateway/wasm"
	"power-claw-bot/impls"
	"power-claw-bot/logger"
	"power-claw-bot/memory"
	"power-claw-bot/prompt/workflow"
	"power-claw-bot/rag"
	"power-claw-bot/tasks"

	"github.com/firasdarwish/ore"
)

// registerServices 将所有接口实现注入到 ore 容器中。
// 注册顺序有依赖关系：IPowerClawConfig 必须在 ILogger 之前注册，
// 因为 logger 的初始化需要从配置中获取 rootDir。
func registerServices() {
	// 注册配置实现（IPowerClawConfig）
	impls.Register()

	// 注册日志实现（ILogger），依赖 IPowerClawConfig
	logger.Register()

	// 注册环境管理器（IProcessEnvManager）
	env.Register()

	// 注册记忆管理服务
	memory.Register()

	// 注册 AI 相关服务（IAgentManager、ISkillManager 等）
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

	// 注册 WASM 运行时
	ore.RegisterFunc[wasm.IWasmRuntime](ore.Singleton, func(ctx context.Context) (wasm.IWasmRuntime, context.Context) {
		log := serverids.GetLogger()
		wasmRuntime := wasm.NewRuntime(log)
		return wasmRuntime, ctx
	})
}
