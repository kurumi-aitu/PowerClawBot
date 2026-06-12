package sqlite

import (
	"database/sql"
	"fmt"
	"power-claw-bot/coding_agent_gateway/models"
	"time"
)

// SqliteUserStore 用户存储 SQLite 实现
type SqliteUserStore struct {
	db *SqliteDB
}

// NewSqliteUserStore 创建用户存储实例
func NewSqliteUserStore(db *SqliteDB) *SqliteUserStore {
	return &SqliteUserStore{db: db}
}

// GetUserById 根据 ID 获取用户
func (s *SqliteUserStore) GetUserById(userId string) (*models.User, error) {
	s.db.mu.RLock()
	defer s.db.mu.RUnlock()

	var user models.User
	var lastActiveAt, createdAt int64

	err := s.db.GetDB().QueryRow(
		"SELECT user_id, username, template_name, last_active_at, created_at FROM users WHERE user_id = ?",
		userId,
	).Scan(&user.UserId, &user.Username, &user.TemplateName, &lastActiveAt, &createdAt)

	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("查询用户失败: %w", err)
	}

	user.LastActiveAt = time.Unix(lastActiveAt, 0)
	user.CreatedAt = time.Unix(createdAt, 0)

	return &user, nil
}

// GetOrCreateUser 获取或创建用户
func (s *SqliteUserStore) GetOrCreateUser(userId string) (*models.User, error) {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	now := time.Now()
	nowUnix := now.Unix()

	// 尝试插入，如果已存在则忽略
	_, err := s.db.GetDB().Exec(
		"INSERT OR IGNORE INTO users (user_id, last_active_at, created_at) VALUES (?, ?, ?)",
		userId, nowUnix, nowUnix,
	)
	if err != nil {
		return nil, fmt.Errorf("创建用户失败: %w", err)
	}

	// 查询用户
	var user models.User
	var lastActiveAt, createdAt int64
	err = s.db.GetDB().QueryRow(
		"SELECT user_id, username, template_name, last_active_at, created_at FROM users WHERE user_id = ?",
		userId,
	).Scan(&user.UserId, &user.Username, &user.TemplateName, &lastActiveAt, &createdAt)
	if err != nil {
		return nil, fmt.Errorf("查询用户失败: %w", err)
	}

	user.LastActiveAt = time.Unix(lastActiveAt, 0)
	user.CreatedAt = time.Unix(createdAt, 0)

	return &user, nil
}

// UpdateUserActive 更新用户最后活跃时间
func (s *SqliteUserStore) UpdateUserActive(userId string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"UPDATE users SET last_active_at = ? WHERE user_id = ?",
		time.Now().Unix(), userId,
	)
	if err != nil {
		return fmt.Errorf("更新用户活跃时间失败: %w", err)
	}
	return nil
}

// UpdateUserTemplate 更新用户的模板名称
func (s *SqliteUserStore) UpdateUserTemplate(userId, templateName string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	// 确保用户存在
	now := time.Now().Unix()
	_, err := s.db.GetDB().Exec(
		"INSERT OR IGNORE INTO users (user_id, template_name, last_active_at, created_at) VALUES (?, ?, ?, ?)",
		userId, templateName, now, now,
	)
	if err != nil {
		return fmt.Errorf("创建用户失败: %w", err)
	}

	// 更新模板名称
	_, err = s.db.GetDB().Exec(
		"UPDATE users SET template_name = ?, last_active_at = ? WHERE user_id = ?",
		templateName, now, userId,
	)
	if err != nil {
		return fmt.Errorf("更新用户模板失败: %w", err)
	}
	return nil
}
