package config

// ToolCallConfig 工具调用配置
type ToolCallConfig struct {
	// EnablePersistResults 是否将工具调用结果持久化到磁盘
	EnablePersistResults bool `json:"enablePersistResults"`

	// PersistResultSizeChars 结果持久化的字符数阈值，超过此值将被持久化
	PersistResultSizeChars int `json:"persistResultSizeChars"`
}

// DefaultToolCallConfig 返回默认的工具调用配置
func DefaultToolCallConfig() ToolCallConfig {
	return ToolCallConfig{
		EnablePersistResults:   false,
		PersistResultSizeChars: 200,
	}
}
