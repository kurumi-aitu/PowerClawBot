package sqlite

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"sync"

	_ "modernc.org/sqlite"
)

// SqliteDB SQLite 数据库管理器
type SqliteDB struct {
	// 数据库连接
	db *sql.DB
	// 数据库文件路径
	dbPath string
	// 互斥锁
	mu sync.RWMutex
}

// NewSqliteDB 创建 SQLite 数据库实例
// rootDir: 根目录，数据库文件存储在 rootDir/data/data.db
func NewSqliteDB(rootDir string) (*SqliteDB, error) {
	dataDir := filepath.Join(rootDir, "data")

	// 确保 data 目录存在
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		return nil, fmt.Errorf("创建 data 目录失败: %w", err)
	}

	dbPath := filepath.Join(dataDir, "data.db")

	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, fmt.Errorf("打开数据库失败: %w", err)
	}

	// 启用 WAL 模式提高并发性能
	if _, err := db.Exec("PRAGMA journal_mode=WAL"); err != nil {
		db.Close()
		return nil, fmt.Errorf("设置 WAL 模式失败: %w", err)
	}

	// 设置 busy_timeout
	if _, err := db.Exec("PRAGMA busy_timeout=5000"); err != nil {
		db.Close()
		return nil, fmt.Errorf("设置 busy_timeout 失败: %w", err)
	}

	// 启用外键约束
	if _, err := db.Exec("PRAGMA foreign_keys=ON"); err != nil {
		db.Close()
		return nil, fmt.Errorf("启用外键约束失败: %w", err)
	}

	sdb := &SqliteDB{
		db:     db,
		dbPath: dbPath,
	}

	// 创建表
	if err := sdb.createTables(); err != nil {
		db.Close()
		return nil, fmt.Errorf("创建表失败: %w", err)
	}

	return sdb, nil
}

// createTables 创建数据表
func (s *SqliteDB) createTables() error {
	queries := []string{
		`CREATE TABLE IF NOT EXISTS users (
			user_id       TEXT PRIMARY KEY,
			username      TEXT NOT NULL DEFAULT '',
			role          TEXT NOT NULL DEFAULT 'user',
			last_active_at INTEGER NOT NULL DEFAULT 0
		)`,
		`CREATE TABLE IF NOT EXISTS templates (
			template_id   TEXT PRIMARY KEY,
			user_id       TEXT NOT NULL,
			name          TEXT NOT NULL DEFAULT '',
			description   TEXT NOT NULL DEFAULT '',
			file_name     TEXT NOT NULL DEFAULT '',
			file_path     TEXT NOT NULL DEFAULT '',
			file_size     INTEGER NOT NULL DEFAULT 0,
			created_at    INTEGER NOT NULL DEFAULT 0,
			updated_at    INTEGER NOT NULL DEFAULT 0,
			FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_templates_user_id ON templates(user_id)`,
		`CREATE TABLE IF NOT EXISTS projects (
			project_id   TEXT PRIMARY KEY,
			user_id      TEXT NOT NULL,
			name         TEXT NOT NULL,
			description  TEXT NOT NULL DEFAULT '',
			created_at   INTEGER NOT NULL DEFAULT 0,
			updated_at   INTEGER NOT NULL DEFAULT 0,
			FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id)`,
		`CREATE TABLE IF NOT EXISTS applications (
			app_id        TEXT PRIMARY KEY,
			project_id    TEXT NOT NULL,
			user_id       TEXT NOT NULL,
			name          TEXT NOT NULL,
			remark        TEXT NOT NULL DEFAULT '',
			session_id    TEXT NOT NULL DEFAULT '',
			workspace_dir TEXT NOT NULL DEFAULT '',
			repo_name     TEXT NOT NULL DEFAULT '',
			preview_url   TEXT NOT NULL DEFAULT '',
			token_usage   INTEGER NOT NULL DEFAULT 0,
			created_at    INTEGER NOT NULL DEFAULT 0,
			updated_at    INTEGER NOT NULL DEFAULT 0,
			FOREIGN KEY (project_id) REFERENCES projects(project_id) ON DELETE CASCADE,
			FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_applications_project_id ON applications(project_id)`,
		`CREATE INDEX IF NOT EXISTS idx_applications_user_id ON applications(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_applications_session_id ON applications(session_id)`,
	}

	for _, query := range queries {
		if _, err := s.db.Exec(query); err != nil {
			return fmt.Errorf("执行 SQL 失败: %s, 错误: %w", query, err)
		}
	}

	// 执行数据库迁移
	if err := s.migrateTables(); err != nil {
		return fmt.Errorf("数据库迁移失败: %w", err)
	}

	return nil
}

// migrateTables 执行数据库表迁移
// 检查并添加缺失的列
func (s *SqliteDB) migrateTables() error {
	// 应用表迁移
	// 检查 applications 表是否有 workspace_dir 列
	hasColumn, err := s.hasColumn("applications", "workspace_dir")
	if err != nil {
		return fmt.Errorf("检查 workspace_dir 列失败: %w", err)
	}
	if !hasColumn {
		if _, err := s.db.Exec("ALTER TABLE applications ADD COLUMN workspace_dir TEXT NOT NULL DEFAULT ''"); err != nil {
			return fmt.Errorf("添加 workspace_dir 列失败: %w", err)
		}
	}

	// 检查 applications 表是否有 repo_name 列
	hasColumn, err = s.hasColumn("applications", "repo_name")
	if err != nil {
		return fmt.Errorf("检查 repo_name 列失败: %w", err)
	}
	if !hasColumn {
		if _, err := s.db.Exec("ALTER TABLE applications ADD COLUMN repo_name TEXT NOT NULL DEFAULT ''"); err != nil {
			return fmt.Errorf("添加 repo_name 列失败: %w", err)
		}
	}

	return nil
}

// hasColumn 检查表是否有指定列
func (s *SqliteDB) hasColumn(tableName, columnName string) (bool, error) {
	rows, err := s.db.Query(fmt.Sprintf("PRAGMA table_info(%s)", tableName))
	if err != nil {
		return false, err
	}
	defer rows.Close()

	for rows.Next() {
		var cid int
		var name string
		var typ string
		var notnull int
		var dfltValue interface{}
		var pk int
		if err := rows.Scan(&cid, &name, &typ, &notnull, &dfltValue, &pk); err != nil {
			return false, err
		}
		if name == columnName {
			return true, nil
		}
	}

	return false, nil
}

// GetDB 获取数据库连接
func (s *SqliteDB) GetDB() *sql.DB {
	return s.db
}

// Close 关闭数据库连接
func (s *SqliteDB) Close() error {
	return s.db.Close()
}
