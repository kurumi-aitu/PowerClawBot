package service

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"power-claw-bot/coding_agent_gateway/config"
	gwinterfaces "power-claw-bot/coding_agent_gateway/interfaces"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/common/interfaces"
	"time"
)

// UserService 用户管理服务
// 管理用户信息的持久化存储
type UserService struct {
	logger    interfaces.ILogger
	userStore gwinterfaces.IUserStore
}

// NewUserService 创建用户服务实例
func NewUserService(logger interfaces.ILogger, userStore gwinterfaces.IUserStore) *UserService {
	return &UserService{
		logger:    logger,
		userStore: userStore,
	}
}

// GetUserInfoByToken 通过 token 从 gateway 获取用户信息
func (s *UserService) GetUserInfoByToken(token string) (*models.User, error) {
	// 从 gateway 获取
	s.logger.Info("[UserService] 从 gateway 获取用户信息")
	userInfo, err := s.fetchUserFromGateway(token)
	if err != nil {
		return nil, err
	}

	// 存入数据库
	if s.userStore != nil {
		dbUser, err := s.userStore.GetOrCreateUser(userInfo.UserId)
		if err != nil {
			return nil, fmt.Errorf("创建/获取本地用户失败: %w", err)
		}

		// 更新用户名和角色
		needUpdate := false
		if userInfo.Username != "" && dbUser.Username != userInfo.Username {
			dbUser.Username = userInfo.Username
			needUpdate = true
		}
		if userInfo.Role != "" && dbUser.Role != userInfo.Role {
			dbUser.Role = userInfo.Role
			needUpdate = true
		}
		if needUpdate {
			s.userStore.UpdateUserName(userInfo.UserId, userInfo.Username)
			s.userStore.UpdateUserRole(userInfo.UserId, userInfo.Role)
		}

		// 更新活跃时间
		s.userStore.UpdateUserActive(userInfo.UserId)
	}

	return userInfo, nil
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
		Role:     result.Data.Role,
	}, nil
}

// GetUserById 通过用户 ID 获取用户信息
func (s *UserService) GetUserById(userId string) (*models.User, error) {
	if s.userStore == nil {
		return nil, fmt.Errorf("用户存储未初始化")
	}
	return s.userStore.GetUserById(userId)
}

// GetOrCreateUser 获取或创建用户
func (s *UserService) GetOrCreateUser(userId string) (*models.User, error) {
	if s.userStore == nil {
		return nil, fmt.Errorf("用户存储未初始化")
	}
	return s.userStore.GetOrCreateUser(userId)
}

// UpdateUserActive 更新用户最后活跃时间
func (s *UserService) UpdateUserActive(userId string) error {
	if s.userStore == nil {
		return nil
	}
	return s.userStore.UpdateUserActive(userId)
}

// UpdateSessionPackageManager 更新会话的包管理器
func (s *UserService) UpdateSessionPackageManager(userId, sessionId, packageManager string) error {
	return s.userStore.UpdateUserActive(userId)
}
