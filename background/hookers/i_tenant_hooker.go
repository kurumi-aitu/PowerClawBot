package hookers

import "power-claw-bot/common/interfaces"

// ITenantHooker 租户钩子接口
type ITenantHooker interface {
	// GetId 获取钩子标识
	GetId() string

	// GetHookType 获取钩子类型（grpc/goPlugin/webhook）
	GetHookType() string

	// GetName 获取钩子名称
	GetName() string

	// GetReady 获取钩子是否已准备就绪
	GetReady() bool

	// GetHookPoints 获取钩子作用点
	GetHookPoints() []string

	// Start 启动钩子（启动子程序）
	Start() error

	// Restart 重启钩子（重启子程序）
	Restart() error

	// Stop 停止钩子（停止子程序、断开连接）
	Stop()

	// Authenticate 通过 token 去租户系统进行认证，返回用户信息
	Authenticate(token string, userInfo interfaces.IUser) (interfaces.IUser, error)
}
