package service

import (
	"fmt"
	gwinterfaces "power-claw-bot/coding_agent_gateway/interfaces"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/coding_agent_gateway/utils"
	"power-claw-bot/common/interfaces"
	"time"

	"github.com/google/uuid"
)

// ApplicationService 应用业务服务
type ApplicationService struct {
	logger interfaces.ILogger
	appSt  gwinterfaces.IApplicationStore
}

// NewApplicationService 创建应用服务实例
func NewApplicationService(logger interfaces.ILogger, appSt gwinterfaces.IApplicationStore) *ApplicationService {
	return &ApplicationService{
		logger: logger,
		appSt:  appSt,
	}
}

// CreateApplication 创建应用
func (s *ApplicationService) CreateApplication(userId, projectId, name, remark, sessionId string) (*models.Application, error) {
	now := time.Now()

	// 生成预览地址
	previewId, err := utils.GeneratePreviewId()
	if err != nil {
		return nil, fmt.Errorf("生成预览 ID 失败: %w", err)
	}
	previewUrl := fmt.Sprintf("/pages/%s/", previewId)

	app := &models.Application{
		AppId:      uuid.New().String(),
		ProjectId:  projectId,
		UserId:     userId,
		Name:       name,
		Remark:     remark,
		SessionId:  sessionId,
		PreviewUrl: previewUrl,
		TokenUsage: 0,
		CreatedAt:  now,
		UpdatedAt:  now,
	}

	if err := s.appSt.CreateApplication(app); err != nil {
		return nil, fmt.Errorf("创建应用失败: %w", err)
	}

	s.logger.Info(fmt.Sprintf("[ApplicationService] 应用已创建: %s (%s), 项目: %s", name, app.AppId, projectId))
	return app, nil
}

// ListApplications 获取项目下的应用列表
func (s *ApplicationService) ListApplications(userId, projectId string) ([]*models.Application, error) {
	return s.appSt.ListApplications(userId, projectId)
}

// GetApplication 获取应用详情
func (s *ApplicationService) GetApplication(userId, appId string) (*models.Application, error) {
	return s.appSt.GetApplication(userId, appId)
}

// DeleteApplication 删除应用
func (s *ApplicationService) DeleteApplication(userId, appId string) error {
	// 检查应用是否存在
	app, err := s.appSt.GetApplication(userId, appId)
	if err != nil {
		return fmt.Errorf("查询应用失败: %w", err)
	}
	if app == nil {
		return fmt.Errorf("应用不存在")
	}

	if err := s.appSt.DeleteApplication(userId, appId); err != nil {
		return fmt.Errorf("删除应用失败: %w", err)
	}

	s.logger.Info(fmt.Sprintf("[ApplicationService] 应用已删除: %s (%s)", app.Name, appId))
	return nil
}

// UpdateTokenUsage 更新应用的 Token 使用量
func (s *ApplicationService) UpdateTokenUsage(userId, appId string, tokenUsage int64) error {
	return s.appSt.UpdateTokenUsage(userId, appId, tokenUsage)
}

// SumTokenUsage 统计用户所有应用的 Token 总用量
func (s *ApplicationService) SumTokenUsage(userId string) (int64, error) {
	return s.appSt.SumTokenUsage(userId)
}

// CountApplications 统计用户的应用数
func (s *ApplicationService) CountApplications(userId string) (int, error) {
	return s.appSt.CountApplications(userId)
}

// GetRecentActivity 获取用户最近活跃的应用列表
func (s *ApplicationService) GetRecentActivity(userId string, limit int) ([]*models.Application, error) {
	return s.appSt.GetRecentActivity(userId, limit)
}
