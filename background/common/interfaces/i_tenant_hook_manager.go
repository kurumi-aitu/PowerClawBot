package interfaces

// ITenantHookManager 租户钩子管理器接口
type ITenantHookManager interface {
	// Initialize 初始化钩子管理器
	Initialize() error

	// Shutdown 停止所有钩子（kill 子进程、断开连接）
	Shutdown()

	// Authenticate 通过 `token` 去租户系统进行认证，返回用户信息
	Authenticate(token string, userInfo IUser) (IUser, error)
}
