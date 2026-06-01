package impls

import (
	"context"

	"github.com/firasdarwish/ore"
	"power-claw-bot/common/interfaces"
)

// Register 将 PowerClawConfig 注册为 ore 容器中的单例，使用默认配置路径。
func Register() {
	RegisterWithConfigPath("")
}

// RegisterWithConfigPath 将 PowerClawConfig 注册为 ore 容器中的单例，使用指定配置路径。
func RegisterWithConfigPath(configPath string) {
	ore.RegisterFunc[interfaces.IPowerClawConfig](ore.Singleton, func(ctx context.Context) (interfaces.IPowerClawConfig, context.Context) {
		return NewPowerClawConfig(configPath), ctx
	})
}
