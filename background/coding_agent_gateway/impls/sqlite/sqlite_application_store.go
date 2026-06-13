package sqlite

import (
	"database/sql"
	"fmt"
	"power-claw-bot/coding_agent_gateway/models"
	"time"
)

// SqliteApplicationStore 应用存储 SQLite 实现
type SqliteApplicationStore struct {
	db *SqliteDB
}

// NewSqliteApplicationStore 创建应用存储实例
func NewSqliteApplicationStore(db *SqliteDB) *SqliteApplicationStore {
	return &SqliteApplicationStore{db: db}
}

// CreateApplication 创建应用
func (s *SqliteApplicationStore) CreateApplication(app *models.Application) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	now := time.Now()
	if app.CreatedAt.IsZero() {
		app.CreatedAt = now
	}
	if app.UpdatedAt.IsZero() {
		app.UpdatedAt = now
	}

	_, err := s.db.GetDB().Exec(
		`INSERT INTO applications (app_id, project_id, user_id, name, remark, session_id, workspace_dir, repo_name, preview_url, token_usage, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		app.AppId, app.ProjectId, app.UserId, app.Name, app.Remark,
		app.SessionId, app.WorkspaceDir, app.RepoName, app.PreviewUrl, app.TokenUsage,
		app.CreatedAt.Unix(), app.UpdatedAt.Unix(),
	)
	if err != nil {
		return fmt.Errorf("创建应用失败: %w", err)
	}
	return nil
}

// ListApplications 获取项目下的应用列表
func (s *SqliteApplicationStore) ListApplications(userId, projectId string) ([]*models.Application, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	rows, err := s.db.GetDB().Query(
		`SELECT app_id, project_id, user_id, name, remark, session_id, workspace_dir, repo_name, preview_url, token_usage, created_at, updated_at
		 FROM applications WHERE user_id = ? AND project_id = ? ORDER BY created_at DESC`,
		userId, projectId,
	)
	if err != nil {
		return nil, fmt.Errorf("查询应用列表失败: %w", err)
	}
	defer rows.Close()

	apps := make([]*models.Application, 0)
	for rows.Next() {
		var a models.Application
		var createdAt, updatedAt int64
		if err := rows.Scan(&a.AppId, &a.ProjectId, &a.UserId, &a.Name, &a.Remark,
			&a.SessionId, &a.WorkspaceDir, &a.RepoName, &a.PreviewUrl, &a.TokenUsage, &createdAt, &updatedAt); err != nil {
			return nil, fmt.Errorf("扫描应用行失败: %w", err)
		}
		a.CreatedAt = time.Unix(createdAt, 0)
		a.UpdatedAt = time.Unix(updatedAt, 0)
		apps = append(apps, &a)
	}

	return apps, nil
}

// GetApplication 获取应用详情
func (s *SqliteApplicationStore) GetApplication(userId, appId string) (*models.Application, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	var a models.Application
	var createdAt, updatedAt int64

	err := s.db.GetDB().QueryRow(
		`SELECT app_id, project_id, user_id, name, remark, session_id, workspace_dir, repo_name, preview_url, token_usage, created_at, updated_at
		 FROM applications WHERE user_id = ? AND app_id = ?`,
		userId, appId,
	).Scan(&a.AppId, &a.ProjectId, &a.UserId, &a.Name, &a.Remark,
		&a.SessionId, &a.WorkspaceDir, &a.RepoName, &a.PreviewUrl, &a.TokenUsage, &createdAt, &updatedAt)

	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("查询应用失败: %w", err)
	}

	a.CreatedAt = time.Unix(createdAt, 0)
	a.UpdatedAt = time.Unix(updatedAt, 0)

	return &a, nil
}

// GetApplicationBySessionId 通过会话 ID 获取应用
func (s *SqliteApplicationStore) GetApplicationBySessionId(sessionId string) (*models.Application, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	var a models.Application
	var createdAt, updatedAt int64

	err := s.db.GetDB().QueryRow(
		`SELECT app_id, project_id, user_id, name, remark, session_id, workspace_dir, repo_name, preview_url, token_usage, created_at, updated_at
		 FROM applications WHERE session_id = ?`,
		sessionId,
	).Scan(&a.AppId, &a.ProjectId, &a.UserId, &a.Name, &a.Remark,
		&a.SessionId, &a.WorkspaceDir, &a.RepoName, &a.PreviewUrl, &a.TokenUsage, &createdAt, &updatedAt)

	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("查询应用失败: %w", err)
	}

	a.CreatedAt = time.Unix(createdAt, 0)
	a.UpdatedAt = time.Unix(updatedAt, 0)

	return &a, nil
}

// DeleteApplication 删除应用
func (s *SqliteApplicationStore) DeleteApplication(userId, appId string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"DELETE FROM applications WHERE user_id = ? AND app_id = ?",
		userId, appId,
	)
	if err != nil {
		return fmt.Errorf("删除应用失败: %w", err)
	}
	return nil
}

// DeleteApplicationsByProject 删除项目下的所有应用
func (s *SqliteApplicationStore) DeleteApplicationsByProject(userId, projectId string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"DELETE FROM applications WHERE user_id = ? AND project_id = ?",
		userId, projectId,
	)
	if err != nil {
		return fmt.Errorf("删除项目应用失败: %w", err)
	}
	return nil
}

// UpdateTokenUsage 更新应用的 Token 使用量
func (s *SqliteApplicationStore) UpdateTokenUsage(userId, appId string, tokenUsage int64) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"UPDATE applications SET token_usage = ?, updated_at = ? WHERE user_id = ? AND app_id = ?",
		tokenUsage, time.Now().Unix(), userId, appId,
	)
	if err != nil {
		return fmt.Errorf("更新 Token 使用量失败: %w", err)
	}
	return nil
}

// UpdatePreviewUrl 更新应用的预览地址
func (s *SqliteApplicationStore) UpdatePreviewUrl(userId, appId, previewUrl string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"UPDATE applications SET preview_url = ?, updated_at = ? WHERE user_id = ? AND app_id = ?",
		previewUrl, time.Now().Unix(), userId, appId,
	)
	if err != nil {
		return fmt.Errorf("更新预览地址失败: %w", err)
	}
	return nil
}

// SumTokenUsage 统计用户所有应用的 Token 总用量
func (s *SqliteApplicationStore) SumTokenUsage(userId string) (int64, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	var total int64
	err := s.db.GetDB().QueryRow(
		"SELECT COALESCE(SUM(token_usage), 0) FROM applications WHERE user_id = ?",
		userId,
	).Scan(&total)
	if err != nil {
		return 0, fmt.Errorf("统计 Token 用量失败: %w", err)
	}
	return total, nil
}

// CountApplications 统计用户的应用数
func (s *SqliteApplicationStore) CountApplications(userId string) (int, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	var count int
	err := s.db.GetDB().QueryRow(
		"SELECT COUNT(*) FROM applications WHERE user_id = ?",
		userId,
	).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("统计应用数失败: %w", err)
	}
	return count, nil
}

// GetRecentActivity 获取用户最近活跃的应用列表
func (s *SqliteApplicationStore) GetRecentActivity(userId string, limit int) ([]*models.Application, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	rows, err := s.db.GetDB().Query(
		`SELECT app_id, project_id, user_id, name, remark, session_id, workspace_dir, repo_name, preview_url, token_usage, created_at, updated_at
		 FROM applications WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?`,
		userId, limit,
	)
	if err != nil {
		return nil, fmt.Errorf("查询最近活跃失败: %w", err)
	}
	defer rows.Close()

	apps := make([]*models.Application, 0)
	for rows.Next() {
		var a models.Application
		var createdAt, updatedAt int64
		if err := rows.Scan(&a.AppId, &a.ProjectId, &a.UserId, &a.Name, &a.Remark,
			&a.SessionId, &a.WorkspaceDir, &a.RepoName, &a.PreviewUrl, &a.TokenUsage, &createdAt, &updatedAt); err != nil {
			return nil, fmt.Errorf("扫描应用行失败: %w", err)
		}
		a.CreatedAt = time.Unix(createdAt, 0)
		a.UpdatedAt = time.Unix(updatedAt, 0)
		apps = append(apps, &a)
	}

	return apps, nil
}
