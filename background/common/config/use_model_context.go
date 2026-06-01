package config

// UseModelContext 模型运行时上下文信息
type UseModelContext struct {
	// ID 模型标识符
	ID string `json:"id"`

	// APIKeys API 密钥列表（主密钥和备用密钥）
	APIKeys []string `json:"apiKeys"`

	// Temperature 输出随机性控制
	Temperature float64 `json:"temperature"`

	// TokenUsage 累计 token 消耗统计
	TokenUsage TokensUsage `json:"tokenUsage,omitempty"`

	// IsEnable 是否启用该模型
	IsEnable bool `json:"isEnable"`
}
