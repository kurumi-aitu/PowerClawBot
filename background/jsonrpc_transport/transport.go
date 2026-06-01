package jsonrpc_transport

import (
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/google/uuid"
)

// RPCError 自定义 RPC 错误，支持错误代码和数据
type RPCError struct {
	// 错误代码
	Code int
	// 错误消息
	Message string
	// 错误数据
	Data interface{}
}

// Error 实现 error 接口
func (e *RPCError) Error() string {
	return e.Message
}

// GetCode 获取错误代码
func (e *RPCError) GetCode() interface{} {
	return e.Code
}

// GetMessage 获取错误消息
func (e *RPCError) GetMessage() string {
	return e.Message
}

// NewRPCError 创建 RPC 错误
func NewRPCError(code int, message string, data ...interface{}) *RPCError {
	err := &RPCError{
		Code:    code,
		Message: message,
	}
	if len(data) > 0 {
		err.Data = data[0]
	}
	return err
}

// RPCErrorCoder 自定义错误代码接口，实现此接口的错误将使用自定义代码和消息
type RPCErrorCoder interface {
	GetCode() interface{}
	GetMessage() string
}

// RequestCallback 请求回调
type RequestCallback struct {
	// 成功回调
	Success func(data interface{})
	// 错误回调
	Error func(err error)
}

// Transport 通信传输接口
type Transport struct {
	// 通道名称
	Name string
	// 请求回调映射
	requestMap map[string]*RequestCallback
	// 请求映射锁
	requestMu sync.RWMutex
	// 中间件
	middleware TransportMiddleware
	// 处理函数映射
	handlerMethods map[string]*HandlerFunc
	// 处理函数锁
	handlerMu sync.RWMutex
	// 超时时间
	Timeout time.Duration
	// 是否已启动
	isStarting bool
	// 是否已释放
	isDisposed bool
	// 是否显示日志
	ShowLog bool
	// 关闭事件
	OnCloseEvent func()
	// 连接关闭锁
	closeMu sync.Mutex
}

// NewTransport 创建传输实例
func NewTransport(name string) *Transport {
	return &Transport{
		Name:           name,
		requestMap:     make(map[string]*RequestCallback),
		handlerMethods: make(map[string]*HandlerFunc),
		Timeout:        30 * time.Second,
		ShowLog:        false,
	}
}

// Start 启动传输
func (t *Transport) Start(middleware TransportMiddleware) {
	t.middleware = middleware
	t.middleware.AddListener(func(data string) {
		if t.ShowLog {
			fmt.Printf("[%s] <--- %s\n", t.Name, data)
		}
		t.handleMessage(data)
	})
	t.isStarting = true
}

// handleMessage 处理接收到的消息
func (t *Transport) handleMessage(data string) {
	var msg JSONRPC
	if err := json.Unmarshal([]byte(data), &msg); err != nil {
		fmt.Printf("[%s] 解析消息失败: %v\n", t.Name, err)
		return
	}

	switch msg.Type {
	case "response":
		t.requestMu.RLock()
		callback, exists := t.requestMap[msg.ID]
		t.requestMu.RUnlock()

		if exists {
			t.requestMu.Lock()
			delete(t.requestMap, msg.ID)
			t.requestMu.Unlock()

			if msg.Error != nil {
				callback.Error(fmt.Errorf("%s", msg.Error.Message))
			} else {
				callback.Success(msg.Result)
			}
		}
	case "request":
		go t.handleRequest(msg)
	default:
		// 兼容没有 type 字段的旧格式：按响应处理
		if msg.ID != "" {
			t.requestMu.RLock()
			callback, exists := t.requestMap[msg.ID]
			t.requestMu.RUnlock()

			if exists {
				t.requestMu.Lock()
				delete(t.requestMap, msg.ID)
				t.requestMu.Unlock()

				if msg.Error != nil {
					callback.Error(fmt.Errorf("%s", msg.Error.Message))
				} else {
					callback.Success(msg.Result)
				}
			}
		}
	}
}

// handleRequest 处理请求
func (t *Transport) handleRequest(request JSONRPC) {
	t.handlerMu.RLock()
	handler, exists := t.handlerMethods[request.Method]
	t.handlerMu.RUnlock()

	if !exists {
		t.sendErrorResponse(request.ID, request.Method, NewRPCError(-500, fmt.Sprintf("未找到请求方法: %s", request.Method)))
		return
	}

	// 调用处理方法
	result, err := t.callHandler(handler, request)
	if err != nil {
		t.sendErrorResponse(request.ID, request.Method, err)
		return
	}

	// 发送成功响应
	t.sendSuccessResponse(request.ID, request.Method, result)
}

// callHandler 调用处理函数
func (t *Transport) callHandler(handler *HandlerFunc, request JSONRPC) (interface{}, error) {
	// 准备参数
	args, err := prepareArgs(handler, request)
	if err != nil {
		return nil, err
	}

	// 调用函数
	results := handler.Method.Call(args)

	// 处理返回值
	if len(results) == 0 {
		return nil, nil
	}

	// 检查是否有错误返回
	if len(results) > 1 {
		if err, ok := results[len(results)-1].Interface().(error); ok && err != nil {
			return nil, err
		}
	}

	return results[0].Interface(), nil
}

// Request 发送请求
func (t *Transport) Request(method string, params []interface{}) (interface{}, error) {
	if t.isDisposed {
		return nil, fmt.Errorf("传输通道 %s 已被释放", t.Name)
	}
	if !t.isStarting {
		return nil, fmt.Errorf("传输通道 %s 未启动", t.Name)
	}

	id := uuid.New().String()
	request := JSONRPC{
		ID:     id,
		Method: method,
		Params: params,
		Type:   "request",
	}

	if t.ShowLog {
		fmt.Printf("[%s] ---> %+v\n", t.Name, request)
	}

	// 创建 Promise-like 通道
	resultChan := make(chan interface{}, 1)
	errChan := make(chan error, 1)

	callback := &RequestCallback{
		Success: func(data interface{}) {
			resultChan <- data
		},
		Error: func(err error) {
			errChan <- err
		},
	}

	// 注册回调
	t.requestMu.Lock()
	t.requestMap[id] = callback
	t.requestMu.Unlock()

	// 设置超时
	if t.Timeout > 0 {
		go func() {
			time.Sleep(t.Timeout)
			t.requestMu.Lock()
			if cb, exists := t.requestMap[id]; exists {
				delete(t.requestMap, id)
				cb.Error(fmt.Errorf("执行超时"))
			}
			t.requestMu.Unlock()
		}()
	}

	// 发送请求
	data, err := json.Marshal(request)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}
	t.middleware.PostMessage(string(data))

	// 等待结果
	select {
	case result := <-resultChan:
		return result, nil
	case err := <-errChan:
		return nil, err
	}
}

// RequestAsync 异步发送请求
func (t *Transport) RequestAsync(method string, params []interface{}) error {
	if t.isDisposed {
		return fmt.Errorf("传输通道 %s 已被释放", t.Name)
	}
	if !t.isStarting {
		return fmt.Errorf("传输通道 %s 未启动", t.Name)
	}

	id := uuid.New().String()
	request := JSONRPC{
		ID:     id,
		Method: method,
		Params: params,
		Type:   "request",
	}

	if t.ShowLog {
		fmt.Printf("[%s] ---> %+v\n", t.Name, request)
	}

	// 发送请求（不等待响应）
	data, err := json.Marshal(request)
	if err != nil {
		return fmt.Errorf("序列化请求失败: %w", err)
	}
	t.middleware.PostMessage(string(data))
	return nil
}

// RegisterHandler 注册处理函数
func (t *Transport) RegisterHandler(path string, handler interface{}) {
	handlerFunc := NewHandlerFunc(path, handler)
	t.handlerMu.Lock()
	t.handlerMethods[path] = handlerFunc
	t.handlerMu.Unlock()
}

// RegisterHandlerFunc 注册处理函数（使用函数值）
// 支持任意签名的函数，包括可变参数函数
// 示例：
//   - RegisterHandlerFunc("path", func(args ...interface{}) (interface{}, error) { ... })
//   - RegisterHandlerFunc("path", func(a string, b int) (interface{}, error) { ... })
//   - RegisterHandlerFunc("path", func(a string, args ...interface{}) (interface{}, error) { ... })
func (t *Transport) RegisterHandlerFunc(path string, fn interface{}) {
	handlerFunc := NewHandlerFunc(path, fn)
	t.handlerMu.Lock()
	t.handlerMethods[path] = handlerFunc
	t.handlerMu.Unlock()
}

// sendSuccessResponse 发送成功响应
func (t *Transport) sendSuccessResponse(id string, method string, result interface{}) {
	response := JSONRPC{
		ID:     id,
		Method: method,
		Type:   "response",
		Result: result,
	}

	data, err := json.Marshal(response)
	if err != nil {
		fmt.Printf("[%s] 序列化响应失败: %v\n", t.Name, err)
		return
	}

	t.middleware.PostMessage(string(data))
}

// sendErrorResponse 发送错误响应
func (t *Transport) sendErrorResponse(id string, method string, err error) {
	code := interface{}(-500)
	message := err.Error()

	// 检查是否实现了 RPCErrorCoder 接口
	if coder, ok := err.(RPCErrorCoder); ok {
		code = coder.GetCode()
		message = coder.GetMessage()
	}

	response := JSONRPC{
		ID:     id,
		Method: method,
		Type:   "response",
		Error: &JSONRPCError{
			Code:    code,
			Message: message,
		},
	}

	data, marshalErr := json.Marshal(response)
	if marshalErr != nil {
		fmt.Printf("[%s] 序列化错误响应失败: %v\n", t.Name, marshalErr)
		return
	}

	t.middleware.PostMessage(string(data))
}

// SendNotification 发送通知（单向消息，不需要响应）
func (t *Transport) SendNotification(method string, params []interface{}) error {
	if t.isDisposed {
		return fmt.Errorf("传输通道 %s 已被释放", t.Name)
	}
	if !t.isStarting {
		return fmt.Errorf("传输通道 %s 未启动", t.Name)
	}

	request := JSONRPC{
		Method: method,
		Params: params,
		Type:   "request",
	}

	if t.ShowLog {
		fmt.Printf("[%s] ---> [notification] %+v\n", t.Name, request)
	}

	// 发送请求（不带 ID，不需要响应）
	data, err := json.Marshal(request)
	if err != nil {
		return fmt.Errorf("序列化通知失败: %w", err)
	}
	t.middleware.PostMessage(string(data))
	return nil
}

// Close 关闭传输
func (t *Transport) Close() {
	t.closeMu.Lock()
	defer t.closeMu.Unlock()

	if t.isDisposed {
		return
	}

	t.isDisposed = true
	t.isStarting = false

	// 清空请求回调
	t.requestMu.Lock()
	for id, cb := range t.requestMap {
		cb.Error(fmt.Errorf("连接已关闭"))
		delete(t.requestMap, id)
	}
	t.requestMu.Unlock()

	if t.OnCloseEvent != nil {
		t.OnCloseEvent()
	}
}

// IsDisposed 是否已释放
func (t *Transport) IsDisposed() bool {
	return t.isDisposed
}

// IsStarting 是否已启动
func (t *Transport) IsStarting() bool {
	return t.isStarting
}
