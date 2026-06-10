// package wasm 提供 WebAssembly 插件运行时支持。
// 使用 wazero 作为纯 Go 实现的 WASM 运行时，无需 CGo 依赖。
package wasm

// UserInfo 用户信息（从 WASM 插件返回）
type UserInfo struct {
	// 用户ID
	ID string `json:"id"`
	// 用户名
	UserName string `json:"userName"`
	// 头像URL
	Avatar string `json:"avatar"`
}

// PluginConfig 插件配置
type PluginConfig struct {
	// 插件名称
	Name string `json:"name"`
	// WASM 文件路径
	Path string `json:"path"`
	// 外部平台 baseUrl（传给插件）
	BaseURL string `json:"baseUrl"`
	// .env 文件内容（从插件目录读取）
	EnvContent string `json:"envContent,omitempty"`
}

// PluginError 插件错误
type PluginError struct {
	Success bool   `json:"success"`
	Error   string `json:"error"`
}

// Config 请求配置（传递给 WASM 插件的输入）
type Config struct {
	Token      string `json:"token"`
	BaseURL    string `json:"baseUrl"`
	EnvContent string `json:"envContent,omitempty"`
}

// BalanceResponse 余额响应
type BalanceResponse struct {
	Success bool    `json:"success"`
	Data    *Balance `json:"data,omitempty"`
	Error   string  `json:"error,omitempty"`
}

// Balance 余额数据
type Balance struct {
	TenantID string  `json:"tenantId"`
	Amount   float64 `json:"amount"`
}

// IWasmRuntime WASM 运行时接口
type IWasmRuntime interface {
	// LoadPlugin 加载 WASM 插件
	LoadPlugin(config PluginConfig) error

	// GetUserInfo 调用插件获取用户信息
	GetUserInfo(pluginName string, token string) (*UserInfo, error)

	// GetBalance 获取租户余额
	GetBalance(pluginName string, tenantID string) (*BalanceResponse, error)

	// ConsumeUsage 提交租户用量消耗
	ConsumeUsage(pluginName string, tenantID string, amount int64) (*ConsumeResponse, error)

	// Close 关闭运行时，释放资源
	Close() error
}

// ConsumeResponse 用量消耗响应
type ConsumeResponse struct {
	Success bool   `json:"success"`
	Message string `json:"message,omitempty"`
	Error   string `json:"error,omitempty"`
}
