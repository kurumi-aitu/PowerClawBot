package jsonrpc_transport

// TransportMiddleware 通信中间件接口
type TransportMiddleware interface {
	// PostMessage 发送数据
	PostMessage(data string)
	// AddListener 添加消息监听
	AddListener(event func(data string))
	// RemoveListener 移除消息监听
	RemoveListener(event func(data string))
}
