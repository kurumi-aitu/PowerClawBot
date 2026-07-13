package env

import (
	"context"
	"fmt"

	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/repositories"
)

// UserEnvsManager 用户环境变量管理器实现
type UserEnvsManager struct {
	envRepo  repositories.IEnvRepository
	userRepo repositories.IUserRepository
	logger   interfaces.ILogger
}

// NewUserEnvsManager 创建用户环境变量管理器
func NewUserEnvsManager() *UserEnvsManager {
	db := serverids.GetDataBase()
	logger := serverids.GetLogger()

	return &UserEnvsManager{
		envRepo:  repositories.NewEnvRepository(db.GetDB(), db.GetDialect()),
		userRepo: repositories.NewUserRepository(db.GetDB(), db.GetDialect()),
		logger:   logger,
	}
}

// GetEnvsByUserId 根据用户 ID 获取所有环境变量
func (m *UserEnvsManager) GetEnvsByUserId(userId string) (map[string]string, error) {
	ctx := context.Background()

	rows, err := m.envRepo.ListByUserID(ctx, userId)
	if err != nil {
		return nil, fmt.Errorf("获取用户环境变量失败: %w", err)
	}

	result := make(map[string]string, len(rows))
	for _, row := range rows {
		result[row.Key] = row.Value
	}

	return result, nil
}

// GetEnvsByUserName 根据用户名获取所有环境变量
func (m *UserEnvsManager) GetEnvsByUserName(username string) (map[string]string, error) {
	ctx := context.Background()

	// 先根据用户名获取用户
	user, err := m.userRepo.GetByUsername(ctx, username)
	if err != nil {
		return nil, fmt.Errorf("获取用户失败: %w", err)
	}
	if user == nil {
		return nil, fmt.Errorf("用户不存在: %s", username)
	}

	return m.GetEnvsByUserId(user.ID)
}

// UpdateEnvByUserId 更新用户环境变量（如果不存在则创建）
func (m *UserEnvsManager) UpdateEnvByUserId(userId string, key string, value string) error {
	ctx := context.Background()

	if err := m.envRepo.Upsert(ctx, userId, key, value); err != nil {
		return fmt.Errorf("更新用户环境变量失败: %w", err)
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[UserEnvsManager] 用户 %s 的环境变量 %s 已更新", userId, key))
	}

	return nil
}

// DeleteEnvByUserId 删除用户环境变量
func (m *UserEnvsManager) DeleteEnvByUserId(userId string, key string) error {
	ctx := context.Background()

	if err := m.envRepo.DeleteByKey(ctx, userId, key); err != nil {
		return fmt.Errorf("删除用户环境变量失败: %w", err)
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[UserEnvsManager] 用户 %s 的环境变量 %s 已删除", userId, key))
	}

	return nil
}

// AddEnvByUserId 添加用户环境变量（如果已存在则更新）
func (m *UserEnvsManager) AddEnvByUserId(userId string, key string, value string) error {
	// AddEnv 和 UpdateEnv 逻辑相同，使用 Upsert
	return m.UpdateEnvByUserId(userId, key, value)
}
