package ai

import (
	"context"
	"power-claw-bot/common/interfaces"

	"github.com/firasdarwish/ore"
)

// Register 将 AI 相关服务注册到 ore 容器
func Register() {
	// 注册模型服务
	ore.RegisterFunc[interfaces.IModel](ore.Singleton, func(ctx context.Context) (interfaces.IModel, context.Context) {
		return NewModelAI(), ctx
	})

	// 注册智能体管理器
	ore.RegisterFunc[interfaces.IAgentManager](ore.Singleton, func(ctx context.Context) (interfaces.IAgentManager, context.Context) {
		return NewAgentManager(), ctx
	})

	// 注册技能管理器
	ore.RegisterFunc[interfaces.ISkillManager](ore.Singleton, func(ctx context.Context) (interfaces.ISkillManager, context.Context) {
		return NewSkillManager(), ctx
	})

	// 注册工具管理器
	ore.RegisterFunc[interfaces.IToolsManager](ore.Singleton, func(ctx context.Context) (interfaces.IToolsManager, context.Context) {
		return NewToolsManager(), ctx
	})
}
