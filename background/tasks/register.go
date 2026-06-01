package tasks

import (
	"context"

	"github.com/firasdarwish/ore"
	"power-claw-bot/common/interfaces"
)

// Register 将 CronTaskManager 注册到 ore 容器
func Register() {
	ore.RegisterFunc[interfaces.ITaskManager](ore.Singleton, func(ctx context.Context) (interfaces.ITaskManager, context.Context) {
		return NewCronTaskManager(), ctx
	})
}
