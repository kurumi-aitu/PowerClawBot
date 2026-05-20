package memory

import (
	"context"

	"github.com/firasdarwish/ore"
	"power-claw-bot/common/interfaces"
)

// Register 将记忆系统服务注册到 ore 容器
func Register() {
	ore.RegisterFunc[interfaces.IAgentMemorySystem](ore.Singleton, func(ctx context.Context) (interfaces.IAgentMemorySystem, context.Context) {
		return NewMemorySystem(), ctx
	})
}
