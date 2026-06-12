package hookers

import (
	"context"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"

	"github.com/firasdarwish/ore"
)

// 全局 HookServerManager 实例
var hookServerManager *HookServerManager

// Register 将 MessageHookManager 和 TenantHookManager 注册为 ore 容器中的单例
// 并启动 gRPC 钩子服务器
func Register() {
	// 1. 创建全局 HookServerManager 单例
	cfg := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	hookServerManager = NewHookServerManager(cfg, logger)

	// 2. 启动 TCP Server 监听
	if err := hookServerManager.Start(); err != nil {
		if logger != nil {
			logger.Error("[HookServer] 启动钩子服务器失败", err)
		}
	}

	// 3. 注册 MessageHookManager（注入 hookServer）
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.IHookManager, context.Context) {
		manager := NewMessageHookManager(cfg, logger, hookServerManager)
		hookServerManager.SetMessageHookManager(manager)

		// 初始化钩子管理器
		if err := manager.Initialize(); err != nil {
			if logger != nil {
				logger.Error("[MessageHookManager] 初始化失败", err)
			}
		}

		// 启动所有钩子
		if err := manager.StartAll(); err != nil {
			if logger != nil {
				logger.Error("[MessageHookManager] 启动钩子失败", err)
			}
		}

		return manager, ctx
	})

	// 4. 注册 TenantHookManager（注入 hookServer）
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.ITenantHookManager, context.Context) {
		manager := NewTenantHookManager(cfg, logger, hookServerManager)
		hookServerManager.SetTenantHookManager(manager)

		// 初始化钩子管理器
		if err := manager.Initialize(); err != nil {
			if logger != nil {
				logger.Error("[TenantHookManager] 初始化失败", err)
			}
		}

		// 启动所有钩子
		if err := manager.StartAll(); err != nil {
			if logger != nil {
				logger.Error("[TenantHookManager] 启动钩子失败", err)
			}
		}

		return manager, ctx
	})
}

// StopHookServer 停止 gRPC 钩子服务器
func StopHookServer() {
	if hookServerManager != nil {
		hookServerManager.Stop()
	}
}

// GetMessageHookManager 获取 MessageHookManager 实例
func GetMessageHookManager() *MessageHookManager {
	ctx := context.Background()
	v, err := ore.Get[interfaces.IHookManager](ctx)
	if err != nil {
		return nil
	}
	if manager, ok := v.(*MessageHookManager); ok {
		return manager
	}
	return nil
}

// GetTenantHookManager 获取 TenantHookManager 实例
func GetTenantHookManager() *TenantHookManager {
	ctx := context.Background()
	v, err := ore.Get[interfaces.ITenantHookManager](ctx)
	if err != nil {
		return nil
	}
	if manager, ok := v.(*TenantHookManager); ok {
		return manager
	}
	return nil
}

// GetHookServerManager 获取 HookServerManager 实例
func GetHookServerManager() *HookServerManager {
	return hookServerManager
}
