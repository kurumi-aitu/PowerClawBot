package logger

import (
	"context"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"

	"github.com/firasdarwish/ore"
)

// Register 将 CliLogger 注册为 ore 容器中的单例，从 IPowerClawConfig 获取 rootDir。
func Register() {
	ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.ILogger, context.Context) {
		cfg := serverids.GetPowerClawConfig()
		return NewLogger(cfg.GetRootDir()), ctx
	})
}
