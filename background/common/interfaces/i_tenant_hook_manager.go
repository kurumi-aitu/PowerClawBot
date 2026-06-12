package interfaces

// ITenantHookManager 租户钩子管理器接口
type ITenantHookManager interface {
	// Initialize 初始化钩子管理器
	Initialize() error
	// Authenticate 通过 `token` 去租户系统进行认证，返回用户信息
	Authenticate(token string, userInfo IUser) (IUser, error)
}
