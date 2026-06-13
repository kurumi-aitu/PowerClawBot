package middleware

import (
	"net/http"
	"power-claw-bot/coding_agent_gateway/interfaces"
	"power-claw-bot/coding_agent_gateway/models"

	"github.com/gin-gonic/gin"
)

// contextKey 上下文键类型
type contextKey string

const (
	// UserKey 用户信息在上下文中的键
	UserKey contextKey = "user"
	// TokenKey token 在上下文中的键
	TokenKey contextKey = "token"
)

// AuthMiddleware 认证中间件
// 从请求头获取 token，验证并获取用户信息，存入上下文
func AuthMiddleware(tokenCacheSvc interfaces.ITokenCacheService) gin.HandlerFunc {
	return func(c *gin.Context) {
		// 从 Authorization 头获取 token
		token := c.GetHeader("Authorization")
		if token == "" {
			c.JSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "未提供认证 token",
			})
			c.Abort()
			return
		}

		// 去掉 Bearer 前缀
		if len(token) > 7 && token[:7] == "Bearer " {
			token = token[7:]
		}

		// 通过 token 获取用户信息（带缓存）
		user, err := tokenCacheSvc.GetUserByToken(token)
		if err != nil {
			c.JSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"error":   "认证失败: " + err.Error(),
			})
			c.Abort()
			return
		}

		// 将用户信息和 token 存入上下文
		c.Set(string(UserKey), user)
		c.Set(string(TokenKey), token)

		c.Next()
	}
}

// GetAuthUser 从上下文获取已认证的用户信息
func GetAuthUser(c *gin.Context) *models.User {
	user, exists := c.Get(string(UserKey))
	if !exists {
		return nil
	}
	return user.(*models.User)
}

// GetAuthToken 从上下文获取 token
func GetAuthToken(c *gin.Context) string {
	token, exists := c.Get(string(TokenKey))
	if !exists {
		return ""
	}
	return token.(string)
}
