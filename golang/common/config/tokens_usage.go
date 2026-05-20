package config

// TokensUsage represents token consumption statistics.
type TokensUsage struct {
	// PromptTokens is the number of tokens used in the prompt.
	PromptTokens int `json:"promptTokens"`

	// CompletionTokens is the number of tokens used in the completion.
	CompletionTokens int `json:"completionTokens"`

	// TotalTokens is the total number of tokens used.
	TotalTokens int `json:"totalTokens"`

	// CacheTokens is the number of tokens served from cache.
	CacheTokens int `json:"cacheTokens,omitempty"`
}
