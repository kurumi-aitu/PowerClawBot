package interfaces

// IUserEnvsManager 用户环境变量管理接口
type IUserEnvsManager interface {
	// GetEnvsByUserId 根据用户 ID 获取所有环境变量
	GetEnvsByUserId(userId string) (map[string]string, error)

	// GetEnvsByUserName 根据用户名获取所有环境变量
	GetEnvsByUserName(username string) (map[string]string, error)

	// UpdateEnvByUserId 更新用户环境变量（如果不存在则创建）
	UpdateEnvByUserId(userId string, key string, value string) error

	// DeleteEnvByUserId 删除用户环境变量
	DeleteEnvByUserId(userId string, key string) error

	// AddEnvByUserId 添加用户环境变量（如果已存在则更新）
	AddEnvByUserId(userId string, key string, value string) error
}
