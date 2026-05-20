package jsonrpc_transport

// JSONRPC 通信协议（请求和响应统一结构）
type JSONRPC struct {
	// 通信 ID
	ID string `json:"id"`
	// 请求路径
	Method string `json:"method"`
	// 请求参数（数组或对象形式）
	Params interface{} `json:"params,omitempty"`
	// 请求类型：request 或 response
	Type string `json:"type"`
	// 元数据
	Metadata *JSONRPCMetadata `json:"metadata,omitempty"`
	// 请求返回结果
	Result interface{} `json:"result,omitempty"`
	// 错误信息
	Error *JSONRPCError `json:"error,omitempty"`
}

// JSONRPCError JSON-RPC 错误结构
type JSONRPCError struct {
	// 错误代码
	Code interface{} `json:"code"`
	// 错误消息
	Message string `json:"message"`
	// 错误数据
	Data interface{} `json:"data,omitempty"`
}

// JSONRPCMetadata JSON-RPC 元数据
type JSONRPCMetadata struct {
	// 认证信息
	Auth string `json:"auth,omitempty"`
	// 版本信息
	Version string `json:"version,omitempty"`
}
