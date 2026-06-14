package utils

import (
	"fmt"
	"os"
	"time"

	"power-claw-bot/common/interfaces"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// JWT 密钥（生产环境应使用环境变量）
var jwtSecret = func() []byte {
	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		secret = "power-claw-bot-default-secret-change-in-production"
	}
	return []byte(secret)
}()

// 访问令牌有效期
const accessTokenExpiry = 15 * 24 * time.Hour

// 刷新令牌有效期
const refreshTokenExpiry = 7 * 24 * time.Hour

// TenantAuthFunc 租户认证函数
// 由外部设置，用于 JWT 验证失败时的备选认证
// 参数：token 字符串
// 返回：用户信息、错误
var TenantAuthFunc func(token string) (interfaces.IUser, error)

// GenerateAccessToken 生成访问令牌
func GenerateAccessToken(payload interfaces.IJwtPayload) (string, error) {
	claims := jwt.MapClaims{
		"userId":   payload.UserId,
		"username": payload.Username,
		"role":     payload.Role,
		"tokenId":  payload.TokenId,
		"iat":      time.Now().Unix(),
		"exp":      time.Now().Add(accessTokenExpiry).Unix(),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(jwtSecret)
}

// GenerateRefreshToken 生成刷新令牌
func GenerateRefreshToken(payload interfaces.IJwtPayload) (string, error) {
	claims := jwt.MapClaims{
		"userId":   payload.UserId,
		"username": payload.Username,
		"role":     payload.Role,
		"tokenId":  payload.TokenId,
		"iat":      time.Now().Unix(),
		"exp":      time.Now().Add(refreshTokenExpiry).Unix(),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(jwtSecret)
}

// GenerateTokenPair 生成一对 token（访问令牌 + 刷新令牌）
func GenerateTokenPair(userId, username, role string) (*interfaces.ITokenResponse, error) {
	tokenId := uuid.New().String()
	payload := interfaces.IJwtPayload{
		UserId:   userId,
		Username: username,
		Role:     role,
		TokenId:  tokenId,
	}

	accessToken, err := GenerateAccessToken(payload)
	if err != nil {
		return nil, err
	}

	refreshToken, err := GenerateRefreshToken(payload)
	if err != nil {
		return nil, err
	}

	return &interfaces.ITokenResponse{
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
		ExpiresIn:    int(accessTokenExpiry.Seconds()),
	}, nil
}

// VerifyToken 验证并解码 JWT token
// 优先使用 JWT 验证，如果失败且配置了 TenantAuthFunc，则尝试租户钩子认证
func VerifyToken(tokenStr string) (*interfaces.IJwtPayload, error) {
	// 尝试 JWT 验证
	token, err := jwt.Parse(tokenStr, func(token *jwt.Token) (interface{}, error) {
		return jwtSecret, nil
	})
	if err == nil {
		// JWT 验证成功
		claims, ok := token.Claims.(jwt.MapClaims)
		if ok && token.Valid {
			payload := &interfaces.IJwtPayload{
				UserId:   getStringClaim(claims, "userId"),
				Username: getStringClaim(claims, "username"),
				Role:     getStringClaim(claims, "role"),
				TokenId:  getStringClaim(claims, "tokenId"),
			}
			return payload, nil
		}
	}

	// JWT 验证失败，尝试租户钩子认证
	if TenantAuthFunc != nil {
		user, hookErr := TenantAuthFunc(tokenStr)
		if hookErr == nil && user.Username != "" {
			// 租户钩子认证成功，返回一个模拟的 JwtPayload
			return &interfaces.IJwtPayload{
				UserId:   user.Id,
				Username: user.Username,
				Role:     user.Role,
				TokenId:  fmt.Sprintf("tenant_%s", user.Id),
			}, nil
		}
	}

	// 两种验证都失败，返回原始 JWT 错误
	return nil, err
}

// DecodeToken 解码 JWT token（不验证签名，用于调试）
func DecodeToken(tokenStr string) (*interfaces.IJwtPayload, error) {
	parser := jwt.NewParser(jwt.WithoutClaimsValidation())
	token, _, err := parser.ParseUnverified(tokenStr, jwt.MapClaims{})
	if err != nil {
		return nil, err
	}

	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		return nil, jwt.ErrTokenInvalidClaims
	}

	payload := &interfaces.IJwtPayload{
		UserId:   getStringClaim(claims, "userId"),
		Username: getStringClaim(claims, "username"),
		Role:     getStringClaim(claims, "role"),
		TokenId:  getStringClaim(claims, "tokenId"),
	}
	return payload, nil
}

// getStringClaim 安全地从 claims 中获取字符串值
func getStringClaim(claims jwt.MapClaims, key string) string {
	val, ok := claims[key]
	if !ok {
		return ""
	}
	s, ok := val.(string)
	if !ok {
		return ""
	}
	return s
}
