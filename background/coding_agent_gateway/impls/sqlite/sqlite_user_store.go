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
	var lastActiveAt int64

	err := s.db.GetDB().QueryRow(
		"SELECT user_id, username, role, last_active_at FROM users WHERE user_id = ?",
		userId,
	).Scan(&user.UserId, &user.Username, &user.Role, &lastActiveAt)

	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("查询用户失败: %w", err)
	}

	user.LastActiveAt = time.Unix(lastActiveAt, 0)

	return &user, nil
}

// GetOrCreateUser 获取或创建用户
func (s *SqliteUserStore) GetOrCreateUser(userId string) (*models.User, error) {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	now := time.Now().Unix()

	// 尝试插入，如果已存在则忽略
	_, err := s.db.GetDB().Exec(
		"INSERT OR IGNORE INTO users (user_id, last_active_at) VALUES (?, ?)",
		userId, now,
	)
	if err != nil {
		return nil, fmt.Errorf("创建用户失败: %w", err)
	}

	// 查询用户
	var user models.User
	var lastActiveAt int64
	err = s.db.GetDB().QueryRow(
		"SELECT user_id, username, role, last_active_at FROM users WHERE user_id = ?",
		userId,
	).Scan(&user.UserId, &user.Username, &user.Role, &lastActiveAt)
	if err != nil {
		return nil, fmt.Errorf("查询用户失败: %w", err)
	}

	user.LastActiveAt = time.Unix(lastActiveAt, 0)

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

// UpdateUserName 更新用户名
func (s *SqliteUserStore) UpdateUserName(userId, username string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"UPDATE users SET username = ? WHERE user_id = ?",
		username, userId,
	)
	if err != nil {
		return fmt.Errorf("更新用户名失败: %w", err)
	}
	return nil
}

// UpdateUserRole 更新用户角色
func (s *SqliteUserStore) UpdateUserRole(userId, role string) error {
	s.db.mu.Lock()
	defer s.db.mu.Unlock()

	_, err := s.db.GetDB().Exec(
		"UPDATE users SET role = ? WHERE user_id = ?",
		role, userId,
	)
	if err != nil {
		return fmt.Errorf("更新用户角色失败: %w", err)
	}
	return nil
}
