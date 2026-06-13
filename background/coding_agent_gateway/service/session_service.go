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

// sessionCacheItem 会话缓存项
type sessionCacheItem struct {
	workspace *SessionWorkspace
	expireAt  time.Time
}

// SessionService 会话服务
// 管理会话的工作空间信息缓存
type SessionService struct {
	logger interfaces.ILogger
	// 会话工作空间信息缓存 (sessionId -> *sessionCacheItem)
	cache sync.Map
}

// 缓存过期时间：1 小时
const sessionCacheExpiration = 1 * time.Hour

// NewSessionService 创建会话服务实例
func NewSessionService(logger interfaces.ILogger) *SessionService {
	svc := &SessionService{
		logger: logger,
	}

	// 启动定期清理过期缓存的 goroutine
	go svc.cleanExpiredCache()

	return svc
}

// cleanExpiredCache 定期清理过期缓存
func (s *SessionService) cleanExpiredCache() {
	ticker := time.NewTicker(10 * time.Minute)
	defer ticker.Stop()

	for range ticker.C {
		now := time.Now()
		s.cache.Range(func(key, value interface{}) bool {
			item := value.(*sessionCacheItem)
			if now.After(item.expireAt) {
				s.cache.Delete(key)
				s.logger.Debug(fmt.Sprintf("[SessionService] 清理过期缓存: sessionId=%s", key))
			}
			return true
		})
	}
}

// GetWorkspace 获取会话的工作空间信息
// 如果缓存中没有，则从主 gateway 获取
func (s *SessionService) GetWorkspace(sessionId, token string) (*SessionWorkspace, error) {
	// 先从缓存中查找
	if cached, ok := s.cache.Load(sessionId); ok {
		item := cached.(*sessionCacheItem)
		// 检查是否过期
		if time.Now().Before(item.expireAt) {
			s.logger.Debug(fmt.Sprintf("[SessionService] 从缓存获取工作空间信息: sessionId=%s", sessionId))
			return item.workspace, nil
		}
		// 过期了，删除
		s.cache.Delete(sessionId)
	}

	// 缓存中没有或已过期，从主 gateway 获取
	s.logger.Info(fmt.Sprintf("[SessionService] 缓存未命中，从主 gateway 获取工作空间信息: sessionId=%s", sessionId))
	workspace, err := s.fetchWorkspaceFromGateway(sessionId, token)
	if err != nil {
		return nil, fmt.Errorf("从主 gateway 获取工作空间信息失败: %w", err)
	}

	// 存入缓存（带过期时间）
	s.cache.Store(sessionId, &sessionCacheItem{
		workspace: workspace,
		expireAt:  time.Now().Add(sessionCacheExpiration),
	})
	s.logger.Info(fmt.Sprintf("[SessionService] 工作空间信息已缓存: sessionId=%s, workspaceDir=%s", sessionId, workspace.WorkspaceDir))

	return workspace, nil
}

// GetWorkspaceFromCache 从缓存获取会话的工作空间信息
// 如果缓存中没有或已过期，返回 nil
func (s *SessionService) GetWorkspaceFromCache(sessionId string) *SessionWorkspace {
	if cached, ok := s.cache.Load(sessionId); ok {
		item := cached.(*sessionCacheItem)
		// 检查是否过期
		if time.Now().Before(item.expireAt) {
			return item.workspace
		}
		// 过期了，删除
		s.cache.Delete(sessionId)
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
