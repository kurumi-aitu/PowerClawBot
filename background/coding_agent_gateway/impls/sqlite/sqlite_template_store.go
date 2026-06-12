package sqlite

import (
	"database/sql"
	"fmt"
	"power-claw-bot/coding_agent_gateway/models"
	"time"
)

// SqliteTemplateStore 模板存储 SQLite 实现
type SqliteTemplateStore struct {
	db *SqliteDB
}

// NewSqliteTemplateStore 创建模板存储实例
func NewSqliteTemplateStore(db *SqliteDB) *SqliteTemplateStore {
	return &SqliteTemplateStore{db: db}
}

// CreateTemplate 创建模板
func (s *SqliteTemplateStore) CreateTemplate(template *models.Template) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	now := time.Now()
	if template.CreatedAt.IsZero() {
		template.CreatedAt = now
	}
	if template.UpdatedAt.IsZero() {
		template.UpdatedAt = now
	}

	_, err := s.db.GetDB().Exec(
		`INSERT INTO templates (template_id, user_id, name, description, file_name, file_path, file_size, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		template.TemplateId, template.UserId, template.Name, template.Description,
		template.FileName, template.FilePath, template.FileSize,
		template.CreatedAt.Unix(), template.UpdatedAt.Unix(),
	)
	if err != nil {
		return fmt.Errorf("创建模板失败: %w", err)
	}
	return nil
}

// ListTemplates 获取用户的模板列表
func (s *SqliteTemplateStore) ListTemplates(userId string) ([]*models.Template, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	rows, err := s.db.GetDB().Query(
		`SELECT template_id, user_id, name, description, file_name, file_path, file_size, created_at, updated_at
		 FROM templates WHERE user_id = ? ORDER BY created_at DESC`,
		userId,
	)
	if err != nil {
		return nil, fmt.Errorf("查询模板列表失败: %w", err)
	}
	defer rows.Close()

	templates := make([]*models.Template, 0)
	for rows.Next() {
		var t models.Template
		var createdAt, updatedAt int64
		if err := rows.Scan(&t.TemplateId, &t.UserId, &t.Name, &t.Description,
			&t.FileName, &t.FilePath, &t.FileSize, &createdAt, &updatedAt); err != nil {
			return nil, fmt.Errorf("扫描模板行失败: %w", err)
		}
		t.CreatedAt = time.Unix(createdAt, 0)
		t.UpdatedAt = time.Unix(updatedAt, 0)
		templates = append(templates, &t)
	}

	return templates, nil
}

// GetTemplate 获取模板详情
func (s *SqliteTemplateStore) GetTemplate(userId, templateId string) (*models.Template, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	var t models.Template
	var createdAt, updatedAt int64

	err := s.db.GetDB().QueryRow(
		`SELECT template_id, user_id, name, description, file_name, file_path, file_size, created_at, updated_at
		 FROM templates WHERE user_id = ? AND template_id = ?`,
		userId, templateId,
	).Scan(&t.TemplateId, &t.UserId, &t.Name, &t.Description,
		&t.FileName, &t.FilePath, &t.FileSize, &createdAt, &updatedAt)

	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("查询模板失败: %w", err)
	}

	t.CreatedAt = time.Unix(createdAt, 0)
	t.UpdatedAt = time.Unix(updatedAt, 0)

	return &t, nil
}

// GetTemplateByFileName 通过文件名获取模板
func (s *SqliteTemplateStore) GetTemplateByFileName(userId, fileName string) (*models.Template, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	var t models.Template
	var createdAt, updatedAt int64

	err := s.db.GetDB().QueryRow(
		`SELECT template_id, user_id, name, description, file_name, file_path, file_size, created_at, updated_at
		 FROM templates WHERE user_id = ? AND file_name = ?`,
		userId, fileName,
	).Scan(&t.TemplateId, &t.UserId, &t.Name, &t.Description,
		&t.FileName, &t.FilePath, &t.FileSize, &createdAt, &updatedAt)

	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("查询模板失败: %w", err)
	}

	t.CreatedAt = time.Unix(createdAt, 0)
	t.UpdatedAt = time.Unix(updatedAt, 0)

	return &t, nil
}

// DeleteTemplate 删除模板
func (s *SqliteTemplateStore) DeleteTemplate(userId, templateId string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"DELETE FROM templates WHERE user_id = ? AND template_id = ?",
		userId, templateId,
	)
	if err != nil {
		return fmt.Errorf("删除模板失败: %w", err)
	}
	return nil
}

// DeleteTemplatesByUser 删除用户的所有模板
func (s *SqliteTemplateStore) DeleteTemplatesByUser(userId string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"DELETE FROM templates WHERE user_id = ?",
		userId,
	)
	if err != nil {
		return fmt.Errorf("删除用户模板失败: %w", err)
	}
	return nil
}
