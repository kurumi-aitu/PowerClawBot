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
	// 注册 MessageHookManager（消息钩子管理器）
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.IHookManager, context.Context) {
		cfg := serverids.GetPowerClawConfig()
		logger := serverids.GetLogger()
		manager := NewMessageHookManager(cfg, logger)

		// 初始化钩子管理器
		if err := manager.Initialize(); err != nil {
			if logger != nil {
				logger.Error("[MessageHookManager] 初始化失败", err)
			}
		}

		return manager, ctx
	})

	// 注册 TenantHookManager（租户钩子管理器）
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.ITenantHookManager, context.Context) {
		cfg := serverids.GetPowerClawConfig()
		logger := serverids.GetLogger()
		manager := NewTenantHookManager(cfg, logger)

		// 初始化钩子管理器
		if err := manager.Initialize(); err != nil {
			if logger != nil {
				logger.Error("[TenantHookManager] 初始化失败", err)
			}
		}

		return manager, ctx
	})

	// 启动 gRPC 钩子服务器
	startHookServer()
}

// startHookServer 启动 gRPC 钩子服务器
func startHookServer() {
	cfg := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()

	// 获取 MessageHookManager 和 TenantHookManager
	messageHookManager := GetMessageHookManager()
	tenantHookManager := GetTenantHookManager()

	if messageHookManager == nil || tenantHookManager == nil {
		if logger != nil {
			logger.Error("[HookServer] 无法启动钩子服务器: 管理器未初始化", nil)
		}
		return
	}

	// 创建并启动服务器
	hookServerManager = NewHookServerManager(cfg, logger, messageHookManager, tenantHookManager)
	if err := hookServerManager.Start(); err != nil {
		if logger != nil {
			logger.Error("[HookServer] 启动钩子服务器失败", err)
		}
	}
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
