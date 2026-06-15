package agents

import (
	"context"

	"github.com/firasdarwish/ore"
	"power-claw-bot/common/interfaces"
)

// Register 将智能体相关服务注册到 ore 容器
func Register() {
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

	// 注册用户工具库池管理器
	ore.RegisterFunc[interfaces.IUserToolsLibraryManager](ore.Singleton, func(ctx context.Context) (interfaces.IUserToolsLibraryManager, context.Context) {
		return NewUserToolsLibraryManager(), ctx
	})
}
