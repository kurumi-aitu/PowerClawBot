package sqlite

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"time"

	_ "modernc.org/sqlite"
)

// SqliteDB SQLite 数据库管理器
type SqliteDB struct {
	// 数据库连接
	db *sql.DB
	// 数据库文件路径
	dbPath string
}

// Migration 数据库迁移
type Migration struct {
	// 版本号
	Version int
	// 描述
	Description string
	// 执行函数
	Up func(db *sql.DB) error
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

	// 配置连接池
	db.SetMaxOpenConns(5)                  // SQLite WAL 模式下允许少量并发读
	db.SetMaxIdleConns(2)                  // 保持少量空闲连接
	db.SetConnMaxLifetime(5 * time.Minute) // 连接最大存活时间

	sdb := &SqliteDB{
		db:     db,
		dbPath: dbPath,
	}

	// 执行迁移
	if err := sdb.runMigrations(); err != nil {
		db.Close()
		return nil, fmt.Errorf("数据库迁移失败: %w", err)
	}

	return sdb, nil
}

// getMigrations 获取所有迁移
func (s *SqliteDB) getMigrations() []Migration {
	return []Migration{
		{
			Version:     1,
			Description: "创建基础表结构",
			Up: func(db *sql.DB) error {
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
					if _, err := db.Exec(query); err != nil {
						return fmt.Errorf("执行 SQL 失败: %s, 错误: %w", query, err)
					}
				}
				return nil
			},
		},
	}
}

// runMigrations 执行数据库迁移
func (s *SqliteDB) runMigrations() error {
	// 创建迁移版本表
	if _, err := s.db.Exec(`
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version INTEGER PRIMARY KEY,
			description TEXT NOT NULL DEFAULT '',
			applied_at INTEGER NOT NULL DEFAULT 0
		)
	`); err != nil {
		return fmt.Errorf("创建迁移版本表失败: %w", err)
	}

	// 获取已应用的迁移版本
	appliedVersions, err := s.getAppliedVersions()
	if err != nil {
		return fmt.Errorf("获取已应用版本失败: %w", err)
	}

	// 获取所有迁移
	migrations := s.getMigrations()

	// 执行未应用的迁移
	for _, m := range migrations {
		if _, applied := appliedVersions[m.Version]; applied {
			continue
		}

		// 执行迁移
		if err := m.Up(s.db); err != nil {
			return fmt.Errorf("执行迁移 v%d (%s) 失败: %w", m.Version, m.Description, err)
		}

		// 记录迁移
		if _, err := s.db.Exec(
			"INSERT INTO schema_migrations (version, description, applied_at) VALUES (?, ?, ?)",
			m.Version, m.Description, time.Now().Unix(),
		); err != nil {
			return fmt.Errorf("记录迁移版本失败: %w", err)
		}

		fmt.Printf("[SQLite] 迁移 v%d 已应用: %s\n", m.Version, m.Description)
	}

	return nil
}

// getAppliedVersions 获取已应用的迁移版本
func (s *SqliteDB) getAppliedVersions() (map[int]bool, error) {
	rows, err := s.db.Query("SELECT version FROM schema_migrations")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	versions := make(map[int]bool)
	for rows.Next() {
		var version int
		if err := rows.Scan(&version); err != nil {
			return nil, err
		}
		versions[version] = true
	}

	return versions, nil
}

// GetDB 获取数据库连接
func (s *SqliteDB) GetDB() *sql.DB {
	return s.db
}

// Close 关闭数据库连接
func (s *SqliteDB) Close() error {
	return s.db.Close()
}
