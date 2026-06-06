package managers

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/gateway/utils"
	"sync"
	"time"

	serverids "power-claw-bot/common/serverIds"

	"github.com/google/uuid"
)

// UsersData 用户数据存储文件结构
type UsersData struct {
	Users []interfaces.IUser `json:"users"`
}

// UserManager 用户管理器实现
type UserManager struct {
	// 用户列表（内存缓存）
	users []interfaces.IUser
	// 配置
	config interfaces.IPowerClawConfig
	// 日志记录器
	logger interfaces.ILogger
	// 互斥锁
	mu sync.RWMutex
}

// NewUserManager 创建用户管理器实例
func NewUserManager() *UserManager {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()

	return &UserManager{
		users:  make([]interfaces.IUser, 0),
		config: config,
		logger: logger,
	}
}

// LoadUsersToMemory 从磁盘加载用户到内存
func (m *UserManager) LoadUsersToMemory() error {
	usersDir := filepath.Join(m.config.GetRootDir(), "users")
	usersFilePath := filepath.Join(usersDir, "users.json")

	// 检查用户目录是否存在
	if _, err := os.Stat(usersDir); os.IsNotExist(err) {
		if err := os.MkdirAll(usersDir, 0755); err != nil {
			return fmt.Errorf("创建用户目录失败: %w", err)
		}
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("[UserManager] 创建用户目录: %s", usersDir))
		}
	}

	// 检查 users.json 是否存在
	if _, err := os.Stat(usersFilePath); os.IsNotExist(err) {
		// 创建默认 admin 用户
		now := time.Now().UnixMilli()
		passwordHash, _ := utils.HashPassword("123456")
		adminUser := interfaces.IUser{
			Id:           uuid.New().String(),
			Username:     "admin",
			PasswordHash: passwordHash,
			IsEnabled:    true,
			Role:         "admin",
			CreatedAt:    now,
			UpdatedAt:    now,
		}
		data := UsersData{Users: []interfaces.IUser{adminUser}}
		jsonData, _ := json.MarshalIndent(data, "", "  ")
		if err := os.WriteFile(usersFilePath, jsonData, 0644); err != nil {
			return fmt.Errorf("创建默认用户文件失败: %w", err)
		}
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("[UserManager] 创建默认用户文件，已添加 admin 用户: %s", usersFilePath))
		}
		m.users = []interfaces.IUser{adminUser}
		return nil
	}

	// 读取并解析 users.json
	data, err := os.ReadFile(usersFilePath)
	if err != nil {
		return fmt.Errorf("读取用户文件失败: %w", err)
	}

	var usersData UsersData
	if err := json.Unmarshal(data, &usersData); err != nil {
		return fmt.Errorf("解析用户文件失败: %w", err)
	}

	m.mu.Lock()
	m.users = usersData.Users
	m.mu.Unlock()

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[UserManager] 加载 %d 个用户", len(m.users)))
	}
	return nil
}

// GetUser 根据用户名获取用户
func (m *UserManager) GetUser(username string) (*interfaces.IUser, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	for _, u := range m.users {
		if u.Username == username {
			user := u
			return &user, nil
		}
	}
	return nil, nil
}

// GetUserById 根据 ID 获取用户
func (m *UserManager) GetUserById(id string) (*interfaces.IUser, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	for _, u := range m.users {
		if u.Id == id {
			user := u
			return &user, nil
		}
	}
	return nil, fmt.Errorf("用户不存在: %s", id)
}

// CreateUser 创建新用户
func (m *UserManager) CreateUser(user interfaces.IUser) (*interfaces.IUser, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	// 检查用户名是否已存在
	for _, u := range m.users {
		if u.Username == user.Username {
			return nil, fmt.Errorf("用户名已存在: %s", user.Username)
		}
	}

	// 创建新用户对象
	now := time.Now().UnixMilli()
	newUser := interfaces.IUser{
		Id:           uuid.New().String(),
		Username:     user.Username,
		PasswordHash: user.PasswordHash,
		IsEnabled:    user.IsEnabled,
		Role:         user.Role,
		Agent:        user.Agent,
		TenantId:     user.TenantId,
		CreatedAt:    now,
		UpdatedAt:    now,
	}

	// 添加到内存
	m.users = append(m.users, newUser)

	// 保存到磁盘
	if err := m.saveUsers(); err != nil {
		return nil, err
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[UserManager] 用户已创建: %s (role: %s)", newUser.Username, newUser.Role))
	}
	return &newUser, nil
}

// UpdateUser 更新用户信息
func (m *UserManager) UpdateUser(user interfaces.IUser) (*interfaces.IUser, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	index := -1
	for i, u := range m.users {
		if u.Id == user.Id {
			index = i
			break
		}
	}
	if index == -1 {
		return nil, fmt.Errorf("用户不存在: %s", user.Id)
	}

	// 更新时间戳
	user.UpdatedAt = time.Now().UnixMilli()

	// 更新内存中的用户
	m.users[index] = user

	// 保存到磁盘
	if err := m.saveUsers(); err != nil {
		return nil, err
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[UserManager] 用户已更新: %s", user.Username))
	}
	return &user, nil
}

// DeleteUser 删除用户
func (m *UserManager) DeleteUser(username string) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	index := -1
	for i, u := range m.users {
		if u.Username == username {
			index = i
			break
		}
	}
	if index == -1 {
		return fmt.Errorf("用户不存在: %s", username)
	}

	// 从内存中删除
	m.users = append(m.users[:index], m.users[index+1:]...)

	// 保存到磁盘
	if err := m.saveUsers(); err != nil {
		return err
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[UserManager] 用户已删除: %s", username))
	}
	return nil
}

// VerifyPassword 验证密码
func (m *UserManager) VerifyPassword(username, password string) (bool, error) {
	user, err := m.GetUser(username)
	if err != nil {
		return false, err
	}
	if user == nil {
		return false, fmt.Errorf("用户不存在: %s", username)
	}
	return utils.VerifyPassword(password, user.PasswordHash), nil
}

// UpdatePassword 更新密码
func (m *UserManager) UpdatePassword(username, newPassword string) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	index := -1
	for i, u := range m.users {
		if u.Username == username {
			index = i
			break
		}
	}
	if index == -1 {
		return fmt.Errorf("用户不存在: %s", username)
	}

	// 哈希新密码
	passwordHash, err := utils.HashPassword(newPassword)
	if err != nil {
		return fmt.Errorf("哈希密码失败: %w", err)
	}

	m.users[index].PasswordHash = passwordHash
	m.users[index].UpdatedAt = time.Now().UnixMilli()

	// 保存到磁盘
	if err := m.saveUsers(); err != nil {
		return err
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[UserManager] 密码已更新: %s", username))
	}
	return nil
}

// GetUsers 获取所有用户列表
func (m *UserManager) GetUsers() []interfaces.IUser {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.users
}

// saveUsers 保存用户列表到磁盘
func (m *UserManager) saveUsers() error {
	usersDir := filepath.Join(m.config.GetRootDir(), "users")
	usersFilePath := filepath.Join(usersDir, "users.json")

	data := UsersData{Users: m.users}
	jsonData, err := json.MarshalIndent(data, "", "  ")
	if err != nil {
		return fmt.Errorf("序列化用户数据失败: %w", err)
	}

	return os.WriteFile(usersFilePath, jsonData, 0644)
}
