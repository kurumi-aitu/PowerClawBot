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

	// 1. 注册 MessageHookManager
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.IHookManager, context.Context) {
		manager := NewMessageHookManager(cfg, logger)

		// 初始化钩子管理器
		if err := manager.Initialize(); err != nil {
			if logger != nil {
				logger.Error("[MessageHookManager] 初始化失败", err)
			}
		}

		// 启动所有钩子（连接到子模块）
		if err := manager.StartAll(); err != nil {
			if logger != nil {
				logger.Error("[MessageHookManager] 启动钩子失败", err)
			}
		}

		return manager, ctx
	})

	// 2. 注册 TenantHookManager
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.ITenantHookManager, context.Context) {
		manager := NewTenantHookManager(cfg, logger)

		// 初始化钩子管理器
		if err := manager.Initialize(); err != nil {
			if logger != nil {
				logger.Error("[TenantHookManager] 初始化失败", err)
			}
		}

		// 启动所有钩子（连接到子模块）
		if err := manager.StartAll(); err != nil {
			if logger != nil {
				logger.Error("[TenantHookManager] 启动钩子失败", err)
			}
		}

		return manager, ctx
	})
}
