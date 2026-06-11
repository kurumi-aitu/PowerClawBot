package hookers

import (
	"context"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"

	"github.com/firasdarwish/ore"
)

// Register 将 HookManager 注册为 ore 容器中的单例
func Register() {
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.IHookManager, context.Context) {
		cfg := serverids.GetPowerClawConfig()
		logger := serverids.GetLogger()
		manager := NewHookManager(cfg, logger)

		// 初始化钩子管理器
		if err := manager.Initialize(); err != nil {
			if logger != nil {
				logger.Error("[HookManager] 初始化失败", err)
			}
		}

		return manager, ctx
	})
}
