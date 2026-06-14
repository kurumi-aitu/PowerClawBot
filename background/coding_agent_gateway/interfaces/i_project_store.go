package interfaces

import "power-claw-bot/coding_agent_gateway/models"

// IProjectStore 项目存储接口
type IProjectStore interface {
	// CreateProject 创建项目
	CreateProject(project *models.Project) error
	// ListProjects 获取用户的项目列表
	ListProjects(userId string) ([]*models.Project, error)
	// GetProject 获取项目详情
	GetProject(userId, projectId string) (*models.Project, error)
	// UpdateProject 更新项目信息
	UpdateProject(userId, projectId, name, description string) error
	// DeleteProject 删除项目（级联删除子应用由业务层处理）
	DeleteProject(userId, projectId string) error
	// CountProjects 统计用户项目数
	CountProjects(userId string) (int, error)
}
