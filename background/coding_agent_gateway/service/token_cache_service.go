package service

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/common/interfaces"
	"sync"
	"time"
)

// TokenCacheItem token 缓存项
type TokenCacheItem struct {
	// 用户信息
	User *models.User
	// 原始 token
	Token string
	// 过期时间
	ExpireAt time.Time
}

// TokenCacheService Token 缓存服务
// 管理用户 token 和信息的缓存
type TokenCacheService struct {
	logger  interfaces.ILogger
	cache   sync.Map // token -> *TokenCacheItem
	client  *http.Client
}

// 默认缓存过期时间：10 天
const defaultCacheExpiration = 10 * 24 * time.Hour

// NewTokenCacheService 创建 Token 缓存服务实例
func NewTokenCacheService(logger interfaces.ILogger) *TokenCacheService {
	svc := &TokenCacheService{
		logger: logger,
		client: &http.Client{Timeout: 10 * time.Second},
	}

	// 启动定期清理过期缓存的 goroutine
	go svc.cleanExpiredCacheRoutine()

	return svc
}

// cleanExpiredCacheRoutine 定期清理过期缓存
func (s *TokenCacheService) cleanExpiredCacheRoutine() {
	ticker := time.NewTicker(30 * time.Minute)
	defer ticker.Stop()

	for range ticker.C {
		s.CleanExpired()
	}
}

// GetToken 获取缓存的 token
func (s *TokenCacheService) GetToken() (string, error) {
	// 遍历缓存找到一个有效的 token
	var validToken string
	s.cache.Range(func(key, value interface{}) bool {
		item := value.(*TokenCacheItem)
		if time.Now().Before(item.ExpireAt) {
			validToken = item.Token
			return false // 找到一个有效 token，停止遍历
		}
		// 过期了，删除
		s.cache.Delete(key)
		return true
	})

	if validToken != "" {
		return validToken, nil
	}

	return "", fmt.Errorf("没有有效的 token，请先登录")
}

// GetUserByToken 通过 token 获取用户信息
func (s *TokenCacheService) GetUserByToken(token string) (*models.User, error) {
	// 先从缓存查找
	if cached, ok := s.cache.Load(token); ok {
		item := cached.(*TokenCacheItem)
		if time.Now().Before(item.ExpireAt) {
			return item.User, nil
		}
		// 过期了，删除
		s.cache.Delete(token)
	}

	// 缓存未命中，从 gateway 获取
	user, err := s.fetchUserFromGateway(token)
	if err != nil {
		return nil, err
	}

	// 存入缓存
	s.cache.Store(token, &TokenCacheItem{
		User:     user,
		Token:    token,
		ExpireAt: time.Now().Add(defaultCacheExpiration),
	})

	return user, nil
}

// SetToken 缓存 token 和用户信息
func (s *TokenCacheService) SetToken(token string, user *models.User) {
	s.cache.Store(token, &TokenCacheItem{
		User:     user,
		Token:    token,
		ExpireAt: time.Now().Add(defaultCacheExpiration),
	})
	s.logger.Info(fmt.Sprintf("[TokenCacheService] Token 已缓存: userId=%s, username=%s", user.UserId, user.Username))
}

// InvalidateToken 使 token 缓存失效
func (s *TokenCacheService) InvalidateToken(token string) {
	s.cache.Delete(token)
	s.logger.Info("[TokenCacheService] Token 缓存已清除")
}

// CleanExpired 清理过期缓存
func (s *TokenCacheService) CleanExpired() {
	now := time.Now()
	s.cache.Range(func(key, value interface{}) bool {
		item := value.(*TokenCacheItem)
		if now.After(item.ExpireAt) {
			s.cache.Delete(key)
		}
		return true
	})
}

// fetchUserFromGateway 从主 gateway 获取用户信息
func (s *TokenCacheService) fetchUserFromGateway(token string) (*models.User, error) {
	cfg := config.Get()
	url := fmt.Sprintf("%s/users/me", cfg.GatewayBaseURL)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求 gateway 失败: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("gateway 返回错误: status=%d", resp.StatusCode)
	}

	// 解析响应
	var result struct {
		Success bool `json:"success"`
		Data    struct {
			Id       string `json:"id"`
			Username string `json:"username"`
			Role     string `json:"role"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &result); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w", err)
	}

	if !result.Success {
		return nil, fmt.Errorf("gateway 返回失败")
	}

	return &models.User{
		UserId:   result.Data.Id,
		Username: result.Data.Username,
		Role:     result.Data.Role,
	}, nil
}
