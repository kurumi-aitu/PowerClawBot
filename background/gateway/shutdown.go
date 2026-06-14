package main

import (
	serverids "power-claw-bot/common/serverIds"
)

// shutdownModules 关闭所有模块
// 按照初始化的逆序执行关闭操作
func shutdownModules() {
	logger := serverids.GetLogger()

	logger.Info("[Gateway] Shutting down modules...")

	// 1. 停止消息钩子管理器（kill 子进程）
	logger.Info("[Gateway] Shutting down MessageHookManager...")
	messageHookManager := serverids.GetMessageHookManager()
	if messageHookManager != nil {
		messageHookManager.Shutdown()
	}

	// 2. 停止租户钩子管理器（kill 子进程）
	logger.Info("[Gateway] Shutting down TenantHookManager...")
	tenantHookManager := serverids.GetTenantHookManager()
	if tenantHookManager != nil {
		tenantHookManager.Shutdown()
	}

	logger.Info("[Gateway] All modules shut down")
}
