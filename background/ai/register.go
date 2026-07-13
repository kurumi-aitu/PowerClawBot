package ai

import (
	"context"
	"power-claw-bot/common/interfaces"

	"github.com/firasdarwish/ore"

)

// Register 将 AI 相关服务注册到 ore 容器
func Register() {
	// 注册模型服务
	ore.RegisterFunc[interfaces.IModel](ore.Singleton, func(ctx context.Context) (interfaces.IModel, context.Context) {
		return NewModelAI(), ctx
	})
}
