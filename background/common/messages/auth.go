package messages

// IJwtPayload JWT Payload 结构
type IJwtPayload struct {
	// 用户 ID
	UserId string `json:"userId"`
	// 用户名
	Username string `json:"username"`
	// 用户角色
	Role string `json:"role"` // 'admin' | 'user' | 'tenant'
	// Token 唯一 ID（用于单点登录）
	TokenId string `json:"tokenId,omitempty"`
	// 签发时间 (issued at)
	Iat int64 `json:"iat"`
	// 过期时间 (expiration time)
	Exp int64 `json:"exp"`
}

// ITokenResponse Token 响应结构
type ITokenResponse struct {
	// 短期访问令牌（15分钟）
	AccessToken string `json:"accessToken"`
	// 长期刷新令牌（7天）
	RefreshToken string `json:"refreshToken"`
	// 访问令牌过期秒数
	ExpiresIn int `json:"expiresIn"`
}
