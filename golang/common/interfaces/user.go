package interfaces

import "power-claw-bot/common/messages"

// IUser 用户接口（类型别名，实际定义在 messages 包）
type IUser = messages.User

// IUserManager 用户管理器接口
type IUserManager interface {
	// GetUsers 用户列表
	GetUsers() []IUser

	// LoadUsersToMemory 从磁盘加载用户到内存
	LoadUsersToMemory() error

	// GetUser 根据用户名获取用户
	GetUser(username string) (*IUser, error)

	// GetUserById 根据 ID 获取用户
	GetUserById(id string) (*IUser, error)

	// CreateUser 创建新用户
	CreateUser(user IUser) (*IUser, error)

	// UpdateUser 更新用户信息
	UpdateUser(user IUser) (*IUser, error)

	// DeleteUser 删除用户
	DeleteUser(username string) error

	// VerifyPassword 验证密码
	VerifyPassword(username string, password string) (bool, error)

	// UpdatePassword 更新密码
	UpdatePassword(username string, newPassword string) error
}
