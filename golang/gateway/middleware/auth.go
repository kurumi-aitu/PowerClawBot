package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"power-claw-bot/gateway/utils"
)

// 认证后的用户信息上下文键
const UserContextKey = "user"

// AuthUser 认证后的用户信息
type AuthUser struct {
	UserId   string `json:"userId"`
	Username string `json:"username"`
	Role     string `json:"role"`
}

// AuthenticateToken JWT 认证中间件
// 验证 Authorization header 中的 Bearer token
// 成功后将用户信息附加到 gin.Context
func AuthenticateToken() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.JSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "Access token required",
			})
			c.Abort()
			return
		}

		// 格式: Bearer TOKEN
		parts := strings.SplitN(authHeader, " ", 2)
		if len(parts) != 2 || parts[0] != "Bearer" {
			c.JSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "Invalid authorization header format",
			})
			c.Abort()
			return
		}

		token := parts[1]
		payload, err := utils.VerifyToken(token)
		if err != nil {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "Invalid or expired token",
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
				"error":   "Authentication required",
			})
			c.Abort()
			return
		}

		authUser, ok := user.(*AuthUser)
		if !ok || authUser.Role != "admin" {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"error":   "Admin privileges required",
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
