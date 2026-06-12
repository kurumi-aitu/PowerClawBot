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
	// UpdateUserTemplate 更新用户的模板名称
	UpdateUserTemplate(userId, templateName string) error
}
