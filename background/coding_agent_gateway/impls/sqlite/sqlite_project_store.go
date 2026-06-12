package sqlite

import (
	"database/sql"
	"fmt"
	"power-claw-bot/coding_agent_gateway/models"
	"time"
)

// SqliteProjectStore 项目存储 SQLite 实现
type SqliteProjectStore struct {
	db *SqliteDB
}

// NewSqliteProjectStore 创建项目存储实例
func NewSqliteProjectStore(db *SqliteDB) *SqliteProjectStore {
	return &SqliteProjectStore{db: db}
}

// CreateProject 创建项目
func (s *SqliteProjectStore) CreateProject(project *models.Project) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	now := time.Now().Unix()
	if project.CreatedAt.IsZero() {
		project.CreatedAt = time.Now()
	}
	if project.UpdatedAt.IsZero() {
		project.UpdatedAt = time.Now()
	}

	_, err := s.db.GetDB().Exec(
		"INSERT INTO projects (project_id, user_id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
		project.ProjectId, project.UserId, project.Name, project.Description,
		project.CreatedAt.Unix(), project.UpdatedAt.Unix(),
	)
	if err != nil {
		return fmt.Errorf("创建项目失败: %w", err)
	}

	_ = now
	return nil
}

// ListProjects 获取用户的项目列表
func (s *SqliteProjectStore) ListProjects(userId string) ([]*models.Project, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	rows, err := s.db.GetDB().Query(
		"SELECT project_id, user_id, name, description, created_at, updated_at FROM projects WHERE user_id = ? ORDER BY created_at DESC",
		userId,
	)
	if err != nil {
		return nil, fmt.Errorf("查询项目列表失败: %w", err)
	}
	defer rows.Close()

	projects := make([]*models.Project, 0)
	for rows.Next() {
		var p models.Project
		var createdAt, updatedAt int64
		if err := rows.Scan(&p.ProjectId, &p.UserId, &p.Name, &p.Description, &createdAt, &updatedAt); err != nil {
			return nil, fmt.Errorf("扫描项目行失败: %w", err)
		}
		p.CreatedAt = time.Unix(createdAt, 0)
		p.UpdatedAt = time.Unix(updatedAt, 0)
		projects = append(projects, &p)
	}

	return projects, nil
}

// GetProject 获取项目详情
func (s *SqliteProjectStore) GetProject(userId, projectId string) (*models.Project, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	var p models.Project
	var createdAt, updatedAt int64

	err := s.db.GetDB().QueryRow(
		"SELECT project_id, user_id, name, description, created_at, updated_at FROM projects WHERE user_id = ? AND project_id = ?",
		userId, projectId,
	).Scan(&p.ProjectId, &p.UserId, &p.Name, &p.Description, &createdAt, &updatedAt)

	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("查询项目失败: %w", err)
	}

	p.CreatedAt = time.Unix(createdAt, 0)
	p.UpdatedAt = time.Unix(updatedAt, 0)

	return &p, nil
}

// UpdateProject 更新项目信息
func (s *SqliteProjectStore) UpdateProject(userId, projectId, name, description string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"UPDATE projects SET name = ?, description = ?, updated_at = ? WHERE user_id = ? AND project_id = ?",
		name, description, time.Now().Unix(), userId, projectId,
	)
	if err != nil {
		return fmt.Errorf("更新项目失败: %w", err)
	}
	return nil
}

// DeleteProject 删除项目
func (s *SqliteProjectStore) DeleteProject(userId, projectId string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"DELETE FROM projects WHERE user_id = ? AND project_id = ?",
		userId, projectId,
	)
	if err != nil {
		return fmt.Errorf("删除项目失败: %w", err)
	}
	return nil
}

// CountProjects 统计用户项目数
func (s *SqliteProjectStore) CountProjects(userId string) (int, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	var count int
	err := s.db.GetDB().QueryRow(
		"SELECT COUNT(*) FROM projects WHERE user_id = ?",
		userId,
	).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("统计项目数失败: %w", err)
	}
	return count, nil
}
