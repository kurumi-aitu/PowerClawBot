package config

// ContextCompactStrategy 上下文压缩策略类型
type ContextCompactStrategy string

const (
	// ContextCompactStrategySummarize 使用摘要替换旧消息
	ContextCompactStrategySummarize ContextCompactStrategy = "summarize"

	// ContextCompactStrategyTruncate 直接截断超过阈值的消息
	ContextCompactStrategyTruncate ContextCompactStrategy = "truncate"

	// ContextCompactStrategySlidingWindow 仅保留最近的 N 条消息
	ContextCompactStrategySlidingWindow ContextCompactStrategy = "slidingWindow"
)

// ContextCompactStrategyConfig 上下文自动压缩配置
type ContextCompactStrategyConfig struct {
	// Enabled 是否启用自动压缩
	Enabled bool `json:"enabled"`

	// PercentageThreshold 触发压缩的比例阈值，当上下文 token 数超过模型最大长度的此比例时触发压缩
	PercentageThreshold float64 `json:"percentageThreshold"`

	// TargetPercentage 压缩后目标 token 数占模型最大长度的比例
	TargetPercentage float64 `json:"targetPercentage"`

	// Strategy 压缩算法策略
	Strategy ContextCompactStrategy `json:"strategy"`

	// ReserveRecentMessages 保留的最近消息数量，这些消息不会被压缩
	ReserveRecentMessages int `json:"reserveRecentMessages"`
}

// DefaultContextCompactStrategyConfig 返回默认的上下文压缩配置
func DefaultContextCompactStrategyConfig() ContextCompactStrategyConfig {
	return ContextCompactStrategyConfig{
		Enabled:               true,
		PercentageThreshold:   0.85,
		TargetPercentage:      0.2,
		Strategy:              ContextCompactStrategySummarize,
		ReserveRecentMessages: 4,
	}
}
