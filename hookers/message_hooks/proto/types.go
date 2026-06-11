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

// AuthenticateRequest 认证请求
type AuthenticateRequest struct {
	// Token 租户平台的认证令牌
	Token string `json:"token"`
	// User 当前用户信息（可选，用于更新）
	User *User `json:"user,omitempty"`
}

// AuthenticateResponse 认证响应
type AuthenticateResponse struct {
	// Success 是否成功
	Success bool `json:"success"`
	// User 认证后的用户信息
	User *User `json:"user,omitempty"`
	// Error 错误信息
	Error string `json:"error,omitempty"`
}

// TenantUserInfo 租户平台返回的用户信息
type TenantUserInfo struct {
	// Id 用户 ID
	Id int64 `json:"id"`
	// UserName 用户昵称
	UserName string `json:"userName"`
	// Avatar 头像 URL
	Avatar string `json:"avatar,omitempty"`
}
