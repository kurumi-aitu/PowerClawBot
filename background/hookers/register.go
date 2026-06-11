package hookers

import (
	"context"
	"fmt"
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

	// 注册 TenantHookManager
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.ITenantHookManager, context.Context) {
		cfg := serverids.GetPowerClawConfig()
		logger := serverids.GetLogger()

		// 从配置中获取租户钩子 gRPC 端点
		endpoint := cfg.GetTenantHookEndpoint()

		manager, err := NewTenantHookManager(endpoint)
		if err != nil {
			if logger != nil {
				logger.Error(fmt.Sprintf("[TenantHookManager] 初始化失败: %v", err), err)
			}
			// 返回 nil，调用方需要处理
			return nil, ctx
		}

		if logger != nil {
			logger.Info("[TenantHookManager] 初始化成功，端点: %s", endpoint)
		}

		return manager, ctx
	})
}
