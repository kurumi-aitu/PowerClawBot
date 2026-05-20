package messages

// CompactResult 上下文压缩结果
type CompactResult struct {
	// 是否成功压缩
	Compacted bool `json:"compacted"`
	// 压缩前的 token 数
	BeforeTokens int `json:"beforeTokens"`
	// 压缩后的 token 数
	AfterTokens int `json:"afterTokens"`
	// 使用的策略
	Strategy string `json:"strategy,omitempty"`
	// 未压缩的原因（如果未压缩）
	Reason string `json:"reason,omitempty"`
	// 压缩生成的摘要内容（如果压缩成功）
	Summary string `json:"summary,omitempty"`
	// 被压缩的原始消息（如果压缩成功）
	CompactedMessages []BaseMessage `json:"compactedMessages,omitempty"`
}

// UserPreference 用户偏好
type UserPreference struct {
	Islike   bool     `json:"islike"`
	Contents []string `json:"contents"`
	Reason   string   `json:"reason"`
}
