package proto

// User 用户信息
type User struct {
	Id           string `json:"id"`
	Username     string `json:"username"`
	PasswordHash string `json:"passwordHash,omitempty"`
	Role         string `json:"role"`
	CreatedAt    int64  `json:"createdAt"`
	UpdatedAt    int64  `json:"updatedAt"`
	IsEnabled    bool   `json:"isEnabled"`
	LastLoginAt  *int64 `json:"lastLoginAt,omitempty"`
	Agent        string `json:"agent,omitempty"`
	AgentType    string `json:"agentType,omitempty"`
	TenantId     string `json:"tenantId,omitempty"`
}

// UserSessionContext 用户会话上下文
type UserSessionContext struct {
	User        User   `json:"user"`
	Message     string `json:"message"`
	SessionId   string `json:"sessionId"`
	Title       string `json:"title"`
	TokensUsage int    `json:"tokensUsage"`
}

// HookToolCallContext 钩子工具调用上下文
type HookToolCallContext struct {
	ToolName  string `json:"toolName"`
	Args      string `json:"args"`
	Result    string `json:"result,omitempty"`
	SessionId string `json:"sessionId"`
	Title     string `json:"title"`
}

// HookResponse 钩子响应
type HookResponse struct {
	Error  string `json:"error,omitempty"`
	Reason string `json:"reason,omitempty"`
}
