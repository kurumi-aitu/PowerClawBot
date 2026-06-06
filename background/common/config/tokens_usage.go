package config

// TokensUsage token 消耗统计
type TokensUsage struct {
	// PromptTokens 提示词消耗的 token 数
	PromptTokens int `json:"promptTokens"`

	// CompletionTokens 补全消耗的 token 数
	CompletionTokens int `json:"completionTokens"`

	// TotalTokens 总消耗 token 数
	TotalTokens int `json:"totalTokens"`

	// CacheTokens 缓存命中的 token 数
	CacheTokens int `json:"cacheTokens,omitempty"`
}
