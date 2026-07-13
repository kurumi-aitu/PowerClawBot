package proto

// User 用户信息（精简版，只传递必要字段给钩子）
type User struct {
	Id        string `json:"id"`
	Username  string `json:"username"`
	Role      string `json:"role"`
	IsEnabled bool   `json:"isEnabled"`
	TenantId  string `json:"tenantId,omitempty"`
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

// GetInfoRequest 获取服务端信息请求
type GetInfoRequest struct {
}

// GetInfoResponse 获取服务端信息响应
type GetInfoResponse struct {
	// Id 钩子唯一标识
	Id string `json:"id"`
	// HookCategory 钩子分类（message 或 tenant）
	HookCategory string `json:"hookCategory"`
	// HookType 钩子类型（grpc）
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
