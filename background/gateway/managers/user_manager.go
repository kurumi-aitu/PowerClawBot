package managers

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"

	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/repositories"
	"power-claw-bot/gateway/utils"
)

// UserManager 用户管理器实现（数据库版本）
type UserManager struct {
	userRepo repositories.IUserRepository
	config   interfaces.IPowerClawConfig
	logger   interfaces.ILogger
}

// NewUserManager 创建用户管理器实例
func NewUserManager() *UserManager {
	db := serverids.GetDataBase()
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()

	return &UserManager{
		userRepo: repositories.NewUserRepository(db.GetDB(), db.GetDialect()),
		config:   config,
		logger:   logger,
	}
}

// LoadUsersToMemory 数据库版无需从磁盘加载，创建默认管理员账号（如不存在）
func (m *UserManager) LoadUsersToMemory() error {
	ctx := context.Background()

	exists, err := m.userRepo.ExistsByUsername(ctx, "admin")
	if err != nil {
		return fmt.Errorf("检查默认用户失败: %w", err)
	}

	if !exists {
		now := time.Now().UnixMilli()
		// 从配置获取默认管理员密码
		defaultPassword := m.config.GetDefaultAdminPassword()
		passwordHash, err := utils.HashPassword(defaultPassword)
		if err != nil {
			return fmt.Errorf("哈希默认密码失败: %w", err)
		}
		adminUser := &repositories.UserRow{
			ID:           uuid.New().String(),
			Username:     "admin",
			PasswordHash: passwordHash,
			Role:         "admin",
			IsEnabled:    true,
			CreatedAt:    now,
			UpdatedAt:    now,
		}
		if err := m.userRepo.Create(ctx, adminUser); err != nil {
			return fmt.Errorf("创建默认 admin 用户失败: %w", err)
		}
		if m.logger != nil {
			m.logger.Info("[UserManager] 创建默认 admin 用户")
		}
	}

	return nil
}

// GetUsers 获取所有用户列表
func (m *UserManager) GetUsers() []interfaces.IUser {
	ctx := context.Background()
	rows, _, err := m.userRepo.List(ctx, repositories.UserFilter{})
	if err != nil {
		if m.logger != nil {
			m.logger.Error("[UserManager] 获取用户列表失败", err)
		}
		return nil
	}
	users := make([]interfaces.IUser, 0, len(rows))
	for _, row := range rows {
		users = append(users, rowToUser(row))
	}
	return users
}

// GetUser 根据用户名获取用户
func (m *UserManager) GetUser(username string) (*interfaces.IUser, error) {
	ctx := context.Background()
	row, err := m.userRepo.GetByUsername(ctx, username)
	if err != nil {
		return nil, nil
	}
	user := rowToUser(row)
	return &user, nil
}

// GetUserById 根据 ID 获取用户
func (m *UserManager) GetUserById(id string) (*interfaces.IUser, error) {
	ctx := context.Background()
	row, err := m.userRepo.GetByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("用户不存在: %s", id)
	}
	user := rowToUser(row)
	return &user, nil
}

// CreateUser 创建新用户
func (m *UserManager) CreateUser(user interfaces.IUser) (*interfaces.IUser, error) {
	ctx := context.Background()

	exists, err := m.userRepo.ExistsByUsername(ctx, user.Username)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, fmt.Errorf("用户名已存在: %s", user.Username)
	}

	row := userToRow(user)
	if err := m.userRepo.Create(ctx, row); err != nil {
		return nil, err
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[UserManager] 用户已创建: %s (role: %s)", row.Username, row.Role))
	}
	created := rowToUser(row)
	return &created, nil
}

// UpdateUser 更新用户信息
func (m *UserManager) UpdateUser(user interfaces.IUser) (*interfaces.IUser, error) {
	ctx := context.Background()
	row := userToRow(user)
	if err := m.userRepo.Update(ctx, row); err != nil {
		return nil, err
	}
	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[UserManager] 用户已更新: %s", user.Username))
	}
	updated := rowToUser(row)
	return &updated, nil
}

// DeleteUser 删除用户（按用户名）
func (m *UserManager) DeleteUser(username string) error {
	ctx := context.Background()
	row, err := m.userRepo.GetByUsername(ctx, username)
	if err != nil {
		return fmt.Errorf("用户不存在: %s", username)
	}
	if err := m.userRepo.Delete(ctx, row.ID); err != nil {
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
	ctx := context.Background()
	row, err := m.userRepo.GetByUsername(ctx, username)
	if err != nil {
		return fmt.Errorf("用户不存在: %s", username)
	}

	passwordHash, err := utils.HashPassword(newPassword)
	if err != nil {
		return fmt.Errorf("哈希密码失败: %w", err)
	}

	if err := m.userRepo.UpdatePassword(ctx, row.ID, passwordHash); err != nil {
		return err
	}
	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[UserManager] 密码已更新: %s", username))
	}
	return nil
}

// ---------------------------------------------------------------------------
// 内部转换辅助函数
// ---------------------------------------------------------------------------

func rowToUser(row *repositories.UserRow) messages.User {
	user := messages.User{
		Id:           row.ID,
		Username:     row.Username,
		PasswordHash: row.PasswordHash,
		Role:         row.Role,
		IsEnabled:    row.IsEnabled,
		LastLoginAt:  row.LastLoginAt,
		CreatedAt:    row.CreatedAt,
		UpdatedAt:    row.UpdatedAt,
	}
	if row.Agent != nil {
		user.Agent = *row.Agent
	}
	if row.AgentType != nil {
		user.AgentType = *row.AgentType
	}
	if row.TenantID != nil {
		user.TenantId = *row.TenantID
	}
	return user
}

func userToRow(user interfaces.IUser) *repositories.UserRow {
	row := &repositories.UserRow{
		ID:           user.Id,
		Username:     user.Username,
		PasswordHash: user.PasswordHash,
		Role:         user.Role,
		IsEnabled:    user.IsEnabled,
		LastLoginAt:  user.LastLoginAt,
		CreatedAt:    user.CreatedAt,
		UpdatedAt:    user.UpdatedAt,
	}
	if user.Agent != "" {
		row.Agent = &user.Agent
	}
	if user.AgentType != "" {
		row.AgentType = &user.AgentType
	}
	if user.TenantId != "" {
		row.TenantID = &user.TenantId
	}
	return row
}
