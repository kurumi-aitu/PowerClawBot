package service

import (
	"fmt"
	gwinterfaces "power-claw-bot/coding_agent_gateway/interfaces"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/common/interfaces"
	"time"

	"github.com/google/uuid"
)

// ProjectService 项目业务服务
type ProjectService struct {
	logger    interfaces.ILogger
	projectSt gwinterfaces.IProjectStore
	appSt     gwinterfaces.IApplicationStore
}

// NewProjectService 创建项目服务实例
func NewProjectService(logger interfaces.ILogger, projectSt gwinterfaces.IProjectStore, appSt gwinterfaces.IApplicationStore) *ProjectService {
	return &ProjectService{
		logger:    logger,
		projectSt: projectSt,
		appSt:     appSt,
	}
}

// CreateProject 创建项目
func (s *ProjectService) CreateProject(userId, name, description string) (*models.Project, error) {
	now := time.Now()
	project := &models.Project{
		ProjectId:   uuid.New().String(),
		UserId:      userId,
		Name:        name,
		Description: description,
		CreatedAt:   now,
		UpdatedAt:   now,
	}

	if err := s.projectSt.CreateProject(project); err != nil {
		return nil, fmt.Errorf("创建项目失败: %w", err)
	}

	s.logger.Info(fmt.Sprintf("[ProjectService] 项目已创建: %s (%s)", name, project.ProjectId))
	return project, nil
}

// ListProjects 获取用户的项目列表
func (s *ProjectService) ListProjects(userId string) ([]*models.Project, error) {
	return s.projectSt.ListProjects(userId)
}

// GetProject 获取项目详情
func (s *ProjectService) GetProject(userId, projectId string) (*models.Project, error) {
	return s.projectSt.GetProject(userId, projectId)
}

// UpdateProject 更新项目信息
// name 和 description 为 nil 时表示不更新，空指针表示清空为 ""
func (s *ProjectService) UpdateProject(userId, projectId string, name, description *string) (*models.Project, error) {
	// 检查项目是否存在
	project, err := s.projectSt.GetProject(userId, projectId)
	if err != nil {
		return nil, fmt.Errorf("查询项目失败: %w", err)
	}
	if project == nil {
		return nil, fmt.Errorf("项目不存在")
	}

	// 更新字段（nil 表示不更新）
	if name != nil {
		project.Name = *name
	}
	if description != nil {
		project.Description = *description
	}
	project.UpdatedAt = time.Now()

	if err := s.projectSt.UpdateProject(userId, projectId, project.Name, project.Description); err != nil {
		return nil, fmt.Errorf("更新项目失败: %w", err)
	}

	return project, nil
}

// DeleteProject 删除项目
func (s *ProjectService) DeleteProject(userId, projectId string, force bool) error {
	// 检查项目是否存在
	project, err := s.projectSt.GetProject(userId, projectId)
	if err != nil {
		return fmt.Errorf("查询项目失败: %w", err)
	}
	if project == nil {
		return fmt.Errorf("项目不存在")
	}

	// 检查是否有应用
	apps, err := s.appSt.ListApplications(userId, projectId)
	if err != nil {
		return fmt.Errorf("查询应用失败: %w", err)
	}

	if len(apps) > 0 && !force {
		return fmt.Errorf("项目下有 %d 个应用，请使用 force=true 级联删除", len(apps))
	}

	// 级联删除应用
	if len(apps) > 0 {
		if err := s.appSt.DeleteApplicationsByProject(userId, projectId); err != nil {
			return fmt.Errorf("删除项目应用失败: %w", err)
		}
		s.logger.Info(fmt.Sprintf("[ProjectService] 已删除项目 %s 下的 %d 个应用", projectId, len(apps)))
	}

	// 删除项目
	if err := s.projectSt.DeleteProject(userId, projectId); err != nil {
		return fmt.Errorf("删除项目失败: %w", err)
	}

	s.logger.Info(fmt.Sprintf("[ProjectService] 项目已删除: %s (%s)", project.Name, projectId))
	return nil
}

// CountProjects 统计用户项目数
func (s *ProjectService) CountProjects(userId string) (int, error) {
	return s.projectSt.CountProjects(userId)
}
