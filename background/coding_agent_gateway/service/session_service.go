package service

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/common/interfaces"
	"sync"
	"time"
)

// SessionWorkspace 会话工作空间信息
type SessionWorkspace struct {
	// 工作空间目录路径
	WorkspaceDir string `json:"workspaceDir"`
}

// SessionService 会话服务
// 管理会话的工作空间信息缓存
type SessionService struct {
	logger interfaces.ILogger
	// 会话工作空间信息缓存 (sessionId -> SessionWorkspace)
	cache sync.Map
}

// NewSessionService 创建会话服务实例
func NewSessionService(logger interfaces.ILogger) *SessionService {
	return &SessionService{
		logger: logger,
	}
}

// GetWorkspace 获取会话的工作空间信息
// 如果缓存中没有，则从主 gateway 获取
func (s *SessionService) GetWorkspace(sessionId, token string) (*SessionWorkspace, error) {
	// 先从缓存中查找
	if cached, ok := s.cache.Load(sessionId); ok {
		s.logger.Debug(fmt.Sprintf("[SessionService] 从缓存获取工作空间信息: sessionId=%s", sessionId))
		return cached.(*SessionWorkspace), nil
	}

	// 缓存中没有，从主 gateway 获取
	s.logger.Info(fmt.Sprintf("[SessionService] 缓存未命中，从主 gateway 获取工作空间信息: sessionId=%s", sessionId))
	workspace, err := s.fetchWorkspaceFromGateway(sessionId, token)
	if err != nil {
		return nil, fmt.Errorf("从主 gateway 获取工作空间信息失败: %w", err)
	}

	// 存入缓存
	s.cache.Store(sessionId, workspace)
	s.logger.Info(fmt.Sprintf("[SessionService] 工作空间信息已缓存: sessionId=%s, workspaceDir=%s", sessionId, workspace.WorkspaceDir))

	return workspace, nil
}

// GetWorkspaceFromCache 从缓存获取会话的工作空间信息
// 如果缓存中没有，返回 nil
func (s *SessionService) GetWorkspaceFromCache(sessionId string) *SessionWorkspace {
	if cached, ok := s.cache.Load(sessionId); ok {
		return cached.(*SessionWorkspace)
	}
	return nil
}

// InvalidateCache 使指定会话的缓存失效
func (s *SessionService) InvalidateCache(sessionId string) {
	s.cache.Delete(sessionId)
	s.logger.Debug(fmt.Sprintf("[SessionService] 缓存已清除: sessionId=%s", sessionId))
}

// fetchWorkspaceFromGateway 从主 gateway 获取工作空间信息
// 调用 GET /api/messages/:sessionId/workspace
func (s *SessionService) fetchWorkspaceFromGateway(sessionId, token string) (*SessionWorkspace, error) {
	cfg := config.Get()
	url := fmt.Sprintf("%s/messages/%s/workspace", cfg.GatewayBaseURL, sessionId)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %w", err)
	}

	// 添加认证 token
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求主 gateway 失败: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("主 gateway 返回错误: status=%d, body=%s", resp.StatusCode, string(body))
	}

	// 解析响应
	var result struct {
		Success bool   `json:"success"`
		Error   string `json:"error"`
		Data    struct {
			WorkspaceDir string `json:"workspaceDir"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &result); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w", err)
	}

	if !result.Success {
		return nil, fmt.Errorf("主 gateway 返回失败: %s", result.Error)
	}

	return &SessionWorkspace{
		WorkspaceDir: result.Data.WorkspaceDir,
	}, nil
}
