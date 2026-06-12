package hookers

import (
	"context"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"

	"github.com/firasdarwish/ore"
)

// Register 将 MessageHookManager 和 TenantHookManager 注册为 ore 容器中的单例
func Register() {
	cfg := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()

	// 1. 注册 MessageHookManager（仅创建实例，不在注册时初始化）
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.IMessageHookManager, context.Context) {
		manager := NewMessageHookManager(cfg, logger)
		return manager, ctx
	})

	// 2. 注册 TenantHookManager（仅创建实例，不在注册时初始化）
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.ITenantHookManager, context.Context) {
		manager := NewTenantHookManager(cfg, logger)
		return manager, ctx
	})
}
