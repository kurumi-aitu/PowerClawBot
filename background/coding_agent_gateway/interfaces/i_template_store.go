package interfaces

import "power-claw-bot/coding_agent_gateway/models"

// ITemplateStore 模板存储接口
type ITemplateStore interface {
	// CreateTemplate 创建模板
	CreateTemplate(template *models.Template) error
	// ListTemplates 获取用户的模板列表
	ListTemplates(userId string) ([]*models.Template, error)
	// GetTemplate 获取模板详情
	GetTemplate(userId, templateId string) (*models.Template, error)
	// GetTemplateByFileName 通过文件名获取模板
	GetTemplateByFileName(userId, fileName string) (*models.Template, error)
	// DeleteTemplate 删除模板
	DeleteTemplate(userId, templateId string) error
	// DeleteTemplatesByUser 删除用户的所有模板
	DeleteTemplatesByUser(userId string) error
}
