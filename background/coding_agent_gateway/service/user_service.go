package service

import (
	"fmt"
	"io"
	"net/http"
	"power-claw-bot/coding_agent_gateway/config"
	gwinterfaces "power-claw-bot/coding_agent_gateway/interfaces"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/common/interfaces"
	"sync"
	"time"

	"encoding/json"
)

// TokenCacheItem token 缓存项
type TokenCacheItem struct {
	// 用户信息
	User *models.User
	// 过期时间
	ExpireAt time.Time
}

// UserService 用户管理服务
// 管理用户信息的持久化存储和 token 缓存
type UserService struct {
	logger     interfaces.ILogger
	userStore  gwinterfaces.IUserStore
	tokenCache sync.Map // token -> *TokenCacheItem
}

// 缓存过期时间
const tokenCacheExpiration = 30 * time.Minute

// NewUserService 创建用户服务实例
func NewUserService(logger interfaces.ILogger, userStore gwinterfaces.IUserStore) *UserService {
	return &UserService{
		logger:    logger,
		userStore: userStore,
	}
}

// GetUserInfoByToken 通过 token 获取用户信息
// 先查缓存，缓存未命中则调用 gateway /me 接口
func (s *UserService) GetUserInfoByToken(token string) (*models.User, error) {
	// 先从缓存查找
	if cached, ok := s.tokenCache.Load(token); ok {
		item := cached.(*TokenCacheItem)
		// 检查是否过期
		if time.Now().Before(item.ExpireAt) {
			s.logger.Debug("[UserService] 从缓存获取用户信息")
			return item.User, nil
		}
		// 过期了，删除缓存
		s.tokenCache.Delete(token)
	}

	// 缓存未命中，从 gateway 获取
	s.logger.Info("[UserService] 缓存未命中，从 gateway 获取用户信息")
	userInfo, err := s.fetchUserFromGateway(token)
	if err != nil {
		return nil, err
	}

	// 存入数据库
	dbUser, err := s.userStore.GetOrCreateUser(userInfo.UserId)
	if err != nil {
		return nil, fmt.Errorf("创建/获取本地用户失败: %w", err)
	}

	// 更新用户名
	if userInfo.Username != "" && dbUser.Username != userInfo.Username {
		// 用户名变化时更新活跃时间
		s.userStore.UpdateUserActive(userInfo.UserId)
	}
	dbUser.Username = userInfo.Username

	// 存入缓存
	s.tokenCache.Store(token, &TokenCacheItem{
		User:     dbUser,
		ExpireAt: time.Now().Add(tokenCacheExpiration),
	})

	return dbUser, nil
}

// fetchUserFromGateway 从主 gateway 获取用户信息
func (s *UserService) fetchUserFromGateway(token string) (*models.User, error) {
	cfg := config.Get()
	url := fmt.Sprintf("%s/users/me", cfg.GatewayBaseURL)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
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
	}, nil
}

// InvalidateTokenCache 使 token 缓存失效
func (s *UserService) InvalidateTokenCache(token string) {
	s.tokenCache.Delete(token)
}

// GetUserById 通过用户 ID 获取用户信息
func (s *UserService) GetUserById(userId string) (*models.User, error) {
	return s.userStore.GetUserById(userId)
}

// GetOrCreateUser 获取或创建用户
func (s *UserService) GetOrCreateUser(userId string) (*models.User, error) {
	return s.userStore.GetOrCreateUser(userId)
}

// UpdateUserTemplate 更新用户的模板信息
func (s *UserService) UpdateUserTemplate(userId, templateName string) error {
	return s.userStore.UpdateUserTemplate(userId, templateName)
}

// UpdateUserActive 更新用户最后活跃时间
func (s *UserService) UpdateUserActive(userId string) error {
	return s.userStore.UpdateUserActive(userId)
}

// HasTemplate 检查用户是否有模板
func (s *UserService) HasTemplate(userId string) (bool, error) {
	user, err := s.userStore.GetUserById(userId)
	if err != nil {
		return false, err
	}
	if user == nil {
		return false, nil
	}
	return user.TemplateName != "", nil
}

// UpdateSessionPackageManager 更新会话的包管理器
// 注意：此方法已简化，session 信息不再存储在用户数据中
func (s *UserService) UpdateSessionPackageManager(userId, sessionId, packageManager string) error {
	// 仅更新用户活跃时间
	return s.userStore.UpdateUserActive(userId)
}
