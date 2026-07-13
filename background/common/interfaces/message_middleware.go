package interfaces

import (
	"power-claw-bot/common/enums"
	"power-claw-bot/common/messages"
)

// IMessageOrientedMiddleware 消息中间件接口
type IMessageOrientedMiddleware interface {
	// RegisterMessageChannel 注册消息通道
	RegisterMessageChannel(sessionId string, messageChannel IMessageChannel) (int, error)

	// UnregisterMessageChannel 注销指定会话的所有消息通道
	UnregisterMessageChannel(sessionId string)

	// UnregisterSingleChannel 注销指定会话中的单个消息通道
	UnregisterSingleChannel(sessionId string, channelId string)

	// SendMessageEvent 向指定会话发送消息事件
	SendMessageEvent(sessionId string, agent *messages.Agent, messageType enums.ChannelMessageType, messageEvent interface{})

	// SendSpecialEvent 向指定会话发送特殊事件
	// 特殊事件，需要无损的传递到前端，包含 事件名称 / 事件数据
	SendSpecialEvent(sessionId string, agent *messages.Agent, eventName string, messageEventData interface{})

	// StartSession 启动或恢复会话消息池
	StartSession(sessionId string) error

	// ClearSessionMessages 清理指定会话的消息历史
	ClearSessionMessages(sessionId string)

	// HasSession 检查指定会话是否存在
	HasSession(sessionId string) bool

	// GetActiveSessions 获取所有活跃的会话 ID 列表
	GetActiveSessions() []string
}
