package interfaces

import "power-claw-bot/coding_agent_gateway/models"

// IUserStore 用户存储接口
type IUserStore interface {
	// GetUserById 根据 ID 获取用户
	GetUserById(userId string) (*models.User, error)
	// GetOrCreateUser 获取或创建用户
	GetOrCreateUser(userId string) (*models.User, error)
	// UpdateUserActive 更新用户最后活跃时间
	UpdateUserActive(userId string) error
	// UpdateUserName 更新用户名
	UpdateUserName(userId, username string) error
	// UpdateUserRole 更新用户角色
	UpdateUserRole(userId, role string) error
}
