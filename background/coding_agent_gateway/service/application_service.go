package service

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"power-claw-bot/coding_agent_gateway/config"
	gwinterfaces "power-claw-bot/coding_agent_gateway/interfaces"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/coding_agent_gateway/utils"
	"power-claw-bot/common/interfaces"
	"time"

	"github.com/google/uuid"
)

// ApplicationService 应用业务服务
type ApplicationService struct {
	logger      interfaces.ILogger
	appSt       gwinterfaces.IApplicationStore
	gitSvc      gwinterfaces.IGitService
	sessionSvc  gwinterfaces.ISessionService
	previewSvc  gwinterfaces.IPreviewService
	client      *http.Client
}

// NewApplicationService 创建应用服务实例
func NewApplicationService(logger interfaces.ILogger, appSt gwinterfaces.IApplicationStore) *ApplicationService {
	return &ApplicationService{
		logger: logger,
		appSt:  appSt,
		client: &http.Client{Timeout: 10 * time.Second},
	}
}

// SetGitService 设置 Git 服务（用于清理工作空间和远程仓库）
func (s *ApplicationService) SetGitService(gitSvc gwinterfaces.IGitService) {
	s.gitSvc = gitSvc
}

// SetSessionService 设置会话服务（用于清理会话缓存）
func (s *ApplicationService) SetSessionService(sessionSvc gwinterfaces.ISessionService) {
	s.sessionSvc = sessionSvc
}

// SetPreviewService 设置预览服务（用于清理预览）
func (s *ApplicationService) SetPreviewService(previewSvc gwinterfaces.IPreviewService) {
	s.previewSvc = previewSvc
}

// CreateApplication 创建应用
// 流程：1. 调用 gateway 创建会话获取 sessionId 和 workspaceDir -> 2. 保存应用到数据库
// username: 用户名，projectName: 项目名称，name: 应用名称
func (s *ApplicationService) CreateApplication(userId, projectId, username, projectName, name, remark, token string) (*models.Application, error) {
	now := time.Now()

	// 调用 gateway 创建会话
	sessionId, workspaceDir, err := s.createSessionFromGateway(token)
	if err != nil {
		return nil, fmt.Errorf("创建会话失败: %w", err)
	}

	// 生成仓库名称: username_projectName_applicationName
	repoName := utils.GenerateRepoName(username, projectName, name)

	// 生成预览地址
	previewId, err := utils.GeneratePreviewId()
	if err != nil {
		// 回滚：清除会话缓存（gateway 侧会话会因 TTL 自动过期）
		s.rollbackSession(sessionId)
		return nil, fmt.Errorf("生成预览 ID 失败: %w", err)
	}
	previewUrl := fmt.Sprintf("/pages/%s/", previewId)

	app := &models.Application{
		AppId:        uuid.New().String(),
		ProjectId:    projectId,
		UserId:       userId,
		Name:         name,
		Remark:       remark,
		SessionId:    sessionId,
		WorkspaceDir: workspaceDir,
		RepoName:     repoName,
		PreviewUrl:   previewUrl,
		TokenUsage:   0,
		CreatedAt:    now,
		UpdatedAt:    now,
	}

	if err := s.appSt.CreateApplication(app); err != nil {
		// 回滚：清除会话缓存
		s.rollbackSession(sessionId)
		return nil, fmt.Errorf("创建应用失败: %w", err)
	}

	s.logger.Info(fmt.Sprintf("[ApplicationService] 应用已创建: %s (%s), 项目: %s, 仓库: %s, 会话: %s", name, app.AppId, projectId, repoName, sessionId))
	return app, nil
}

// rollbackSession 回滚已创建的会话（清除本地缓存）
func (s *ApplicationService) rollbackSession(sessionId string) {
	if s.sessionSvc != nil {
		s.sessionSvc.InvalidateCache(sessionId)
	}
	s.logger.Warn(fmt.Sprintf("[ApplicationService] 已回滚会话: sessionId=%s", sessionId))
}

// createSessionFromGateway 调用 gateway 创建会话
// 返回 sessionId, workspaceDir, error
func (s *ApplicationService) createSessionFromGateway(token string) (string, string, error) {
	cfg := config.Get()
	url := fmt.Sprintf("%s/session/create", cfg.GatewayBaseURL)

	// 创建请求（不需要请求体，用户信息从 token 中获取）
	req, err := http.NewRequest("POST", url, nil)
	if err != nil {
		return "", "", fmt.Errorf("创建请求失败: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)

	resp, err := s.client.Do(req)
	if err != nil {
		return "", "", fmt.Errorf("请求 gateway 失败: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", "", fmt.Errorf("读取响应失败: %w", err)
	}

	if resp.StatusCode != http.StatusCreated {
		return "", "", fmt.Errorf("gateway 返回错误: status=%d, body=%s", resp.StatusCode, string(body))
	}

	// 解析响应
	var result struct {
		Success bool `json:"success"`
		Data    struct {
			SessionId    string `json:"sessionId"`
			WorkspaceDir string `json:"workspaceDir"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &result); err != nil {
		return "", "", fmt.Errorf("解析响应失败: %w", err)
	}

	if !result.Success {
		return "", "", fmt.Errorf("gateway 返回失败")
	}

	s.logger.Info(fmt.Sprintf("[ApplicationService] 会话已创建: sessionId=%s, workspaceDir=%s", result.Data.SessionId, result.Data.WorkspaceDir))
	return result.Data.SessionId, result.Data.WorkspaceDir, nil
}

// ListApplications 获取项目下的应用列表
func (s *ApplicationService) ListApplications(userId, projectId string) ([]*models.Application, error) {
	return s.appSt.ListApplications(userId, projectId)
}

// GetApplication 获取应用详情
func (s *ApplicationService) GetApplication(userId, appId string) (*models.Application, error) {
	return s.appSt.GetApplication(userId, appId)
}

// DeleteApplication 删除应用（同时清理工作空间、远程仓库、预览和会话缓存）
func (s *ApplicationService) DeleteApplication(userId, appId string) error {
	// 检查应用是否存在
	app, err := s.appSt.GetApplication(userId, appId)
	if err != nil {
		return fmt.Errorf("查询应用失败: %w", err)
	}
	if app == nil {
		return fmt.Errorf("应用不存在")
	}

	// 1. 删除预览（非关键，失败仅记录日志）
	if s.previewSvc != nil && app.SessionId != "" {
		s.previewSvc.DeletePreview(app.SessionId)
	}

	// 2. 清除会话缓存（非关键）
	if s.sessionSvc != nil && app.SessionId != "" {
		s.sessionSvc.InvalidateCache(app.SessionId)
	}

	// 3. 删除工作空间目录（非关键，失败仅记录日志）
	if s.gitSvc != nil && app.WorkspaceDir != "" {
		if err := s.gitSvc.DeleteWorkspace(app.WorkspaceDir); err != nil {
			s.logger.Warn(fmt.Sprintf("[ApplicationService] 删除工作空间失败: %v", err))
		}
	}

	// 4. 删除数据库记录
	if err := s.appSt.DeleteApplication(userId, appId); err != nil {
		return fmt.Errorf("删除应用失败: %w", err)
	}

	s.logger.Info(fmt.Sprintf("[ApplicationService] 应用已删除: %s (%s), sessionId=%s", app.Name, appId, app.SessionId))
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

// GetApplicationBySessionId 通过会话 ID 获取应用信息
func (s *ApplicationService) GetApplicationBySessionId(sessionId string) (*models.Application, error) {
	return s.appSt.GetApplicationBySessionId(sessionId)
}

// GetRecentActivity 获取用户最近活跃的应用列表
func (s *ApplicationService) GetRecentActivity(userId string, limit int) ([]*models.Application, error) {
	return s.appSt.GetRecentActivity(userId, limit)
}
