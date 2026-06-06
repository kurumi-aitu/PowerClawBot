package jsonrpc_transport

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"sync"

	"github.com/gorilla/websocket"
)

// WebSocketTransportServer WebSocket 服务端传输通道
type WebSocketTransportServer struct {
	*Transport
	// WebSocket 连接
	conn *websocket.Conn
	// 连接锁
	connMu sync.Mutex
	logger interfaces.ILogger
}

// NewWebSocketTransportServer 创建 WebSocket 服务端传输通道
func NewWebSocketTransportServer(name string, conn *websocket.Conn) *WebSocketTransportServer {
	transport := NewTransport(name)
	server := &WebSocketTransportServer{
		Transport: transport,
		conn:      conn,
		logger:    serverids.GetLogger(),
	}

	// 设置关闭事件
	conn.SetCloseHandler(func(code int, text string) error {
		server.Close()
		return nil
	})

	// 创建并启动中间件
	middleware := &websocketMiddleware{
		conn:     conn,
		listener: nil,
		logger:   serverids.GetLogger(),
	}
	transport.Start(middleware)

	return server
}

// websocketMiddleware WebSocket 中间件实现
type websocketMiddleware struct {
	// WebSocket 连接
	conn *websocket.Conn
	// 消息监听器
	listener func(data string)
	// 连接锁
	mu     sync.Mutex
	logger interfaces.ILogger
}

// PostMessage 发送消息
func (m *websocketMiddleware) PostMessage(data string) {
	m.mu.Lock()
	defer m.mu.Unlock()

	if m.conn != nil {
		err := m.conn.WriteMessage(websocket.TextMessage, []byte(data))
		if err != nil {
			m.logger.Error(fmt.Sprintf("[WebSocketTransport] 发送消息失败: %v", err))
		}
	}
}

// AddListener 添加消息监听
func (m *websocketMiddleware) AddListener(event func(data string)) {
	m.mu.Lock()
	defer m.mu.Unlock()

	m.listener = event

	// 启动消息读取循环
	go m.readMessages()
}

// readMessages 读取消息
func (m *websocketMiddleware) readMessages() {
	defer func() {
		// 连接关闭时触发关闭事件
	}()

	for {
		_, message, err := m.conn.ReadMessage()
		if err != nil {
			if websocket.IsCloseError(err, websocket.CloseNormalClosure, websocket.CloseGoingAway) {
				m.logger.Info("[WebSocketTransport] 连接正常关闭")
			} else {
				m.logger.Error(fmt.Sprintf("[WebSocketTransport] 读取消息失败: %v", err))
			}
			break
		}

		if m.listener != nil {
			m.listener(string(message))
		}
	}
}

// RemoveListener 移除消息监听
func (m *websocketMiddleware) RemoveListener(event func(data string)) {
	m.mu.Lock()
	defer m.mu.Unlock()

	m.listener = nil
}
