package messages

// User 用户
type User struct {
	// 用户唯一标识符 (UUID)
	Id string `json:"id"`
	// 用户名（唯一）
	Username string `json:"username"`
	// bcrypt 哈希后的密码
	PasswordHash string `json:"passwordHash"`
	// 用户角色
	Role string `json:"role"` // 'admin' | 'user' | 'tenant'
	// 创建时间戳
	CreatedAt int64 `json:"createdAt"`
	// 更新时间戳
	UpdatedAt int64 `json:"updatedAt"`
	// 是否启用
	IsEnabled bool `json:"isEnabled"`
	// 最后登录时间戳
	LastLoginAt *int64 `json:"lastLoginAt,omitempty"`
	// 绑定的入口Agent名称（可选）
	Agent string `json:"agent,omitempty"`
	// 绑定类型：agent（智能体）或 group（智能体组），默认为 agent
	AgentType string `json:"agentType,omitempty"`
	// 租户ID（可选，仅当角色为 tenant 时使用）
	TenantId string `json:"tenantId,omitempty"`
}
