package middleware

import (
	"net/http"
	"strings"

	"power-claw-bot/gateway/utils"

	"github.com/gin-gonic/gin"
)

// 认证后的用户信息上下文键
const UserContextKey = "user"

// AuthUser 认证后的用户信息
type AuthUser struct {
	UserId   string `json:"userId"`
	Username string `json:"username"`
	Role     string `json:"role"`
}

// GetTokenFromRequest 从请求头 Authorization 中获取 Bearer <token>
func GetTokenFromRequest(c *gin.Context) string {
	authHeader := c.GetHeader("Authorization")
	if authHeader == "" {
		return ""
	}
	// 格式: Bearer token
	parts := strings.SplitN(authHeader, " ", 2)
	if len(parts) != 2 || parts[0] != "Bearer" {
		return ""
	}
	return parts[1]
}

// 成功后将用户信息附加到 gin.Context
func AuthenticateToken() gin.HandlerFunc {
	return func(c *gin.Context) {
		token := GetTokenFromRequest(c)
		payload, err := utils.VerifyToken(token)
		if err != nil {
			c.JSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "令牌无效或已过期",
			})
			c.Abort()
			return
		}

		c.Set(UserContextKey, &AuthUser{
			UserId:   payload.UserId,
			Username: payload.Username,
			Role:     payload.Role,
		})
		c.Next()
	}
}

// RequireAdmin 管理员权限验证中间件
// 必须先使用 AuthenticateToken 中间件
func RequireAdmin() gin.HandlerFunc {
	return func(c *gin.Context) {
		user, exists := c.Get(UserContextKey)
		if !exists {
			c.JSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "需要身份认证",
			})
			c.Abort()
			return
		}

		authUser, ok := user.(*AuthUser)
		if !ok || authUser.Role != "admin" {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "需要管理员权限",
			})
			c.Abort()
			return
		}

		c.Next()
	}
}

// GetAuthUser 从 gin.Context 中获取认证用户信息
func GetAuthUser(c *gin.Context) *AuthUser {
	user, exists := c.Get(UserContextKey)
	if !exists {
		return nil
	}
	authUser, ok := user.(*AuthUser)
	if !ok {
		return nil
	}
	return authUser
}

// GetRawToken 从 gin.Context 中获取原始 token 字符串
func GetRawToken(c *gin.Context) string {
	return GetTokenFromRequest(c)
}
