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
	"strings"
	"time"

	"github.com/google/uuid"
)

// ApplicationService 应用业务服务
type ApplicationService struct {
	logger      interfaces.ILogger
	appSt       gwinterfaces.IApplicationStore
	userService *UserService
}

// NewApplicationService 创建应用服务实例
func NewApplicationService(logger interfaces.ILogger, appSt gwinterfaces.IApplicationStore, userService *UserService) *ApplicationService {
	return &ApplicationService{
		logger:      logger,
		appSt:       appSt,
		userService: userService,
	}
}

// CreateApplication 创建应用
// 流程：1. 调用 gateway 创建会话获取 sessionId 和 workspaceDir -> 2. 保存应用到数据库
func (s *ApplicationService) CreateApplication(userId, projectId, name, remark string) (*models.Application, error) {
	now := time.Now()

	// 获取用户信息（用于调用 gateway 创建会话）
	var username string
	if s.userService != nil {
		user, err := s.userService.GetUserById(userId)
		if err != nil || user == nil {
			s.logger.Warn(fmt.Sprintf("[ApplicationService] 获取用户信息失败，使用 userId 作为 username: %v", err))
			username = userId
		} else {
			username = user.Username
		}
	} else {
		username = userId
	}

	// 调用 gateway 创建会话
	sessionId, workspaceDir, err := s.createSessionFromGateway(username)
	if err != nil {
		return nil, fmt.Errorf("创建会话失败: %w", err)
	}

	// 生成预览地址
	previewId, err := utils.GeneratePreviewId()
	if err != nil {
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
		PreviewUrl:   previewUrl,
		TokenUsage:   0,
		CreatedAt:    now,
		UpdatedAt:    now,
	}

	if err := s.appSt.CreateApplication(app); err != nil {
		return nil, fmt.Errorf("创建应用失败: %w", err)
	}

	s.logger.Info(fmt.Sprintf("[ApplicationService] 应用已创建: %s (%s), 项目: %s, 会话: %s, 工作空间: %s", name, app.AppId, projectId, sessionId, workspaceDir))
	return app, nil
}

// createSessionFromGateway 调用 gateway 创建会话
// 返回 sessionId, workspaceDir, error
func (s *ApplicationService) createSessionFromGateway(username string) (string, string, error) {
	cfg := config.Get()
	url := fmt.Sprintf("%s/session/create", cfg.GatewayBaseURL)

	// 构建请求体
	reqBody := fmt.Sprintf(`{"username": "%s"}`, username)
	req, err := http.NewRequest("POST", url, strings.NewReader(reqBody))
	if err != nil {
		return "", "", fmt.Errorf("创建请求失败: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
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
