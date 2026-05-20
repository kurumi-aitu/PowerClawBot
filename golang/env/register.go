package env

import (
	"context"

	"github.com/firasdarwish/ore"
	"power-claw-bot/common/interfaces"
)

// Register 将 EnvManager 注册为 ore 容器中的单例。
func Register() {
	ore.RegisterFunc[interfaces.IProcessEnvManager](ore.Singleton, func(ctx context.Context) (interfaces.IProcessEnvManager, context.Context) {
		return NewEnvManager(), ctx
	})
}
