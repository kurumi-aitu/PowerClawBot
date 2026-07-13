package env

import (
	"context"

	"github.com/firasdarwish/ore"
	"power-claw-bot/common/interfaces"
)

// Register 将环境相关服务注册到 ore 容器
func Register() {
	// 注册进程环境管理器
	ore.RegisterFunc[interfaces.IProcessEnvManager](ore.Singleton, func(ctx context.Context) (interfaces.IProcessEnvManager, context.Context) {
		return NewEnvManager(), ctx
	})

	// 注册用户环境变量管理器
	ore.RegisterFunc[interfaces.IUserEnvsManager](ore.Singleton, func(ctx context.Context) (interfaces.IUserEnvsManager, context.Context) {
		return NewUserEnvsManager(), ctx
	})
}
