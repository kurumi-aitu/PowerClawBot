package execute

import (
	"context"

	"github.com/firasdarwish/ore"
	"power-claw-bot/common/interfaces"
)

// Register 将执行引擎相关服务注册到 ore 容器
func Register() {
	// 注册消息中间件
	ore.RegisterFunc[interfaces.IMessageOrientedMiddleware](ore.Singleton, func(ctx context.Context) (interfaces.IMessageOrientedMiddleware, context.Context) {
		return NewMessageOrientedMiddleware(), ctx
	})

	// 注册消息引擎运行器
	ore.RegisterFunc[interfaces.IMessageRunner](ore.Singleton, func(ctx context.Context) (interfaces.IMessageRunner, context.Context) {
		return NewMessageRunner(), ctx
	})

	// 注册消息总线管理器
	ore.RegisterFunc[interfaces.IMessageBusManager](ore.Singleton, func(ctx context.Context) (interfaces.IMessageBusManager, context.Context) {
		return NewIssueMessageBus(), ctx
	})
}
