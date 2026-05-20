package ai

// AbortError 用户主动终止请求的错误
// 该错误不应触发重试或尝试其他模型/API Key
type AbortError struct {
	message string
}

// NewAbortError 创建终止错误
func NewAbortError(message string) *AbortError {
	if message == "" {
		message = "请求已被用户主动终止"
	}
	return &AbortError{message: message}
}

// Error 实现 error 接口
func (e *AbortError) Error() string {
	return e.message
}
