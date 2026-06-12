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

// RegisterRequest 客户端注册请求
type RegisterRequest struct {
	// Id 钩子唯一标识
	Id string `json:"id"`
	// HookCategory 钩子分类（message 或 tenant）
	HookCategory string `json:"hookCategory"`
	// HookType 钩子类型（grpc、goPlugin、webhook）
	HookType string `json:"hookType"`
	// Name 钩子名称
	Name string `json:"name"`
}

// RegisterResponse 注册响应
type RegisterResponse struct {
	// Success 是否成功
	Success bool `json:"success"`
	// Error 错误信息
	Error string `json:"error,omitempty"`
}

// GetInfoRequest 获取客户端信息请求
type GetInfoRequest struct {
}

// GetInfoResponse 获取客户端信息响应
type GetInfoResponse struct {
	// Id 钩子唯一标识
	Id string `json:"id"`
	// HookCategory 钩子分类（message 或 tenant）
	HookCategory string `json:"hookCategory"`
	// HookType 钩子类型（grpc、goPlugin、webhook）
	HookType string `json:"hookType"`
	// Name 钩子名称
	Name string `json:"name"`
}

// ExecuteMessageHookRequest 执行消息钩子请求
type ExecuteMessageHookRequest struct {
	// Method 方法名（BeforeSessionMessage, AfterSessionMessage, BeforeTool, AfterTool）
	Method string `json:"method"`
	// SessionContext 会话上下文
	SessionContext *UserSessionContext `json:"sessionContext,omitempty"`
	// ToolContext 工具调用上下文
	ToolContext *HookToolCallContext `json:"toolContext,omitempty"`
}

// ExecuteMessageHookResponse 执行消息钩子响应
type ExecuteMessageHookResponse struct {
	// Result 钩子响应
	Result *HookResponse `json:"result,omitempty"`
}

// ExecuteTenantHookRequest 执行租户钩子请求
type ExecuteTenantHookRequest struct {
	// Method 方法名（Authenticate）
	Method string `json:"method"`
	// AuthRequest 认证请求
	AuthRequest *AuthenticateRequest `json:"authRequest,omitempty"`
}

// ExecuteTenantHookResponse 执行租户钩子响应
type ExecuteTenantHookResponse struct {
	// Result 认证响应
	Result *AuthenticateResponse `json:"result,omitempty"`
}
