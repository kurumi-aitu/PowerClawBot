package embed

import (
	"context"

	"github.com/firasdarwish/ore"
	"power-claw-bot/common/interfaces"
)

// Register 将文本嵌入服务注册到 ore 容器
func Register() {
	ore.RegisterFunc[interfaces.ITextEmbedding](ore.Singleton, func(ctx context.Context) (interfaces.ITextEmbedding, context.Context) {
		return NewTextEmbedding(), ctx
	})
}
