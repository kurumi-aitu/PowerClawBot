package interfaces

import (
	"power-claw-bot/common/messages"
)

// IMessageChannel 消息通道接口
type IMessageChannel interface {
	// GetId 获取消息通道唯一标识
	GetId() string

	// StartChannel 启动消息通道
	StartChannel() error

	// OnEvent 注册消息事件回调
	OnEvent(event messages.ChannelMessageEvent) error
}
