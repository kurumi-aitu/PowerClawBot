package execute

import (
	"fmt"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"sync"
	"time"
)

// messagePoolState 消息池状态
type messagePoolState struct {
	// 注册的消息通道集合
	channels map[string]interfaces.IMessageChannel
	// 消息队列
	messageQueue []messages.ChannelMessageEvent
	// 消费线程运行标志
	isRunning bool
	// 停止信号
	shouldStop bool
	// 操作锁
	mu sync.Mutex
}

// MessageOrientedMiddleware 消息面向对象中间件
// 负责连接执行引擎和消息通道，管理消息的发送和分发
type MessageOrientedMiddleware struct {
	// 会话消息池映射表
	sessions map[string]*messagePoolState
	// 消息队列最大长度
	maxQueueSize int
	mu           sync.RWMutex
	logger       interfaces.ILogger
}

// NewMessageOrientedMiddleware 创建消息中间件
func NewMessageOrientedMiddleware() *MessageOrientedMiddleware {
	return &MessageOrientedMiddleware{
		sessions:     make(map[string]*messagePoolState),
		maxQueueSize: 500,
		logger:       serverids.GetLogger(),
	}
}

// getOrCreatePool 获取或创建会话消息池
func (m *MessageOrientedMiddleware) getOrCreatePool(sessionId string) *messagePoolState {
	m.mu.Lock()
	defer m.mu.Unlock()

	pool, ok := m.sessions[sessionId]
	if !ok {
		pool = &messagePoolState{
			channels:     make(map[string]interfaces.IMessageChannel),
			messageQueue: make([]messages.ChannelMessageEvent, 0),
			isRunning:    true,
			shouldStop:   false,
		}
		m.sessions[sessionId] = pool
		// 启动消费线程
		go m.startConsumerThread(sessionId, pool)
	}
	return pool
}

// startConsumerThread 启动消费线程
func (m *MessageOrientedMiddleware) startConsumerThread(sessionId string, pool *messagePoolState) {
	for pool.isRunning {
		pool.mu.Lock()

		// 检查是否应该清理消息池
		if pool.shouldStop && len(pool.channels) == 0 && len(pool.messageQueue) == 0 {
			pool.isRunning = false
			pool.mu.Unlock()
			// 从缓存中移除消息池
			m.mu.Lock()
			delete(m.sessions, sessionId)
			m.mu.Unlock()
			m.logger.Info(fmt.Sprintf("[MessageOrientedMiddleware] Session %s pool cleaned up", sessionId))
			return
		}

		// 如果没有注册的通道，丢弃队列中的消息并等待
		if len(pool.channels) == 0 {
			pool.messageQueue = pool.messageQueue[:0]
			pool.mu.Unlock()
			time.Sleep(10 * time.Millisecond)
			continue
		}

		// 从队列中取出消息
		var event *messages.ChannelMessageEvent
		if len(pool.messageQueue) > 0 {
			event = &pool.messageQueue[0]
			pool.messageQueue = pool.messageQueue[1:]
		}

		// 获取通道列表
		channels := make([]interfaces.IMessageChannel, 0, len(pool.channels))
		for _, ch := range pool.channels {
			channels = append(channels, ch)
		}
		pool.mu.Unlock()

		// 如果有消息，分发给所有通道，然后立即继续消费下一条
		if event != nil {
			for _, ch := range channels {
				ch.OnEvent(*event)
			}
			continue
		}

		// 队列为空时等待 10ms，避免空转消耗 CPU
		time.Sleep(10 * time.Millisecond)
	}

	m.logger.Info(fmt.Sprintf("[MessageOrientedMiddleware] Session %s consumer thread stopped", sessionId))
}

// RegisterMessageChannel 注册消息通道
func (m *MessageOrientedMiddleware) RegisterMessageChannel(sessionId string, messageChannel interfaces.IMessageChannel) (int, error) {
	pool := m.getOrCreatePool(sessionId)

	pool.mu.Lock()
	defer pool.mu.Unlock()

	pool.channels[messageChannel.GetId()] = messageChannel
	return 0, nil
}

// UnregisterMessageChannel 注销指定会话的所有消息通道
func (m *MessageOrientedMiddleware) UnregisterMessageChannel(sessionId string) {
	m.mu.RLock()
	pool, ok := m.sessions[sessionId]
	m.mu.RUnlock()

	if !ok {
		return
	}

	pool.mu.Lock()
	defer pool.mu.Unlock()

	pool.channels = make(map[string]interfaces.IMessageChannel)
}

// UnregisterSingleChannel 注销指定会话中的单个消息通道
func (m *MessageOrientedMiddleware) UnregisterSingleChannel(sessionId string, channelId string) {
	m.mu.RLock()
	pool, ok := m.sessions[sessionId]
	m.mu.RUnlock()

	if !ok {
		return
	}

	pool.mu.Lock()
	defer pool.mu.Unlock()

	delete(pool.channels, channelId)
	m.logger.Info(fmt.Sprintf("[MessageOrientedMiddleware] Channel %s unregistered from session %s, remaining: %d", channelId, sessionId, len(pool.channels)))
}

func (m *MessageOrientedMiddleware) SendSpecialEvent(sessionId string, agent *messages.Agent, eventName string, messageEventData interface{}) {
	m.SendMessageEvent(sessionId, agent, enums.ChannelSpecialEvent, map[string]interface{}{
		"name": eventName,
		"data": messageEventData,
	})
}

// SendMessageEvent 向指定会话发送消息事件
func (m *MessageOrientedMiddleware) SendMessageEvent(sessionId string, agent *messages.Agent, messageType enums.ChannelMessageType, messageEvent interface{}) {
	// 如果是假智能体，直接返回，不需要分发消息
	if agent != nil && agent.IsFake {
		return
	}

	if sessionId == "" {
		return
	}

	pool := m.getOrCreatePool(sessionId)

	event := messages.ChannelMessageEvent{
		SessionId: sessionId,
		Type:      messageType,
		Timestamp: time.Now().UnixMilli(),
		Data:      messageEvent,
	}

	pool.mu.Lock()
	defer pool.mu.Unlock()

	// 如果队列已满，移除最旧的消息
	if len(pool.messageQueue) >= m.maxQueueSize {
		pool.messageQueue = pool.messageQueue[1:]
	}
	pool.messageQueue = append(pool.messageQueue, event)
}

// StartSession 启动或恢复会话消息池
func (m *MessageOrientedMiddleware) StartSession(sessionId string) error {
	m.mu.RLock()
	pool, ok := m.sessions[sessionId]
	m.mu.RUnlock()

	if ok {
		pool.mu.Lock()
		pool.shouldStop = false
		pool.mu.Unlock()
	} else {
		m.getOrCreatePool(sessionId)
	}

	return nil
}

// ClearSessionMessages 清理指定会话的消息历史
func (m *MessageOrientedMiddleware) ClearSessionMessages(sessionId string) {
	m.mu.RLock()
	pool, ok := m.sessions[sessionId]
	m.mu.RUnlock()

	if !ok {
		return
	}

	pool.mu.Lock()
	pool.shouldStop = true
	pool.mu.Unlock()

	m.logger.Info(fmt.Sprintf("[MessageOrientedMiddleware] Session %s received stop signal", sessionId))
}

// HasSession 检查指定会话是否存在
func (m *MessageOrientedMiddleware) HasSession(sessionId string) bool {
	m.mu.RLock()
	defer m.mu.RUnlock()
	_, ok := m.sessions[sessionId]
	return ok
}

// GetActiveSessions 获取所有活跃的会话 ID 列表
func (m *MessageOrientedMiddleware) GetActiveSessions() []string {
	m.mu.RLock()
	defer m.mu.RUnlock()

	result := make([]string, 0, len(m.sessions))
	for id := range m.sessions {
		result = append(result, id)
	}
	return result
}
