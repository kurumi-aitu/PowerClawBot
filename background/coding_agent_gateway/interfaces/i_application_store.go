package interfaces

import "power-claw-bot/coding_agent_gateway/models"

// IApplicationStore 应用存储接口
type IApplicationStore interface {
	// CreateApplication 创建应用
	CreateApplication(app *models.Application) error
	// ListApplications 获取项目下的应用列表
	ListApplications(userId, projectId string) ([]*models.Application, error)
	// GetApplication 获取应用详情
	GetApplication(userId, appId string) (*models.Application, error)
	// GetApplicationBySessionId 通过会话 ID 获取应用
	GetApplicationBySessionId(sessionId string) (*models.Application, error)
	// DeleteApplication 删除应用
	DeleteApplication(userId, appId string) error
	// DeleteApplicationsByProject 删除项目下的所有应用
	DeleteApplicationsByProject(userId, projectId string) error
	// UpdateTokenUsage 更新应用的 Token 使用量
	UpdateTokenUsage(userId, appId string, tokenUsage int64) error
	// UpdatePreviewUrl 更新应用的预览地址
	UpdatePreviewUrl(userId, appId, previewUrl string) error
	// SumTokenUsage 统计用户所有应用的 Token 总用量
	SumTokenUsage(userId string) (int64, error)
	// CountApplications 统计用户的应用数
	CountApplications(userId string) (int, error)
	// GetRecentActivity 获取用户最近活跃的应用列表
	GetRecentActivity(userId string, limit int) ([]*models.Application, error)
}
