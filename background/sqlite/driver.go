package sqlite

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/jmoiron/sqlx"
	_ "github.com/mattn/go-sqlite3"

	"power-claw-bot/common/database"
)

// SQLiteDatabase SQLite 数据库实现
type SQLiteDatabase struct {
	db      *sqlx.DB
	dialect *database.SQLiteDialect
	dbPath  string
	debug   bool
}

// NewSQLiteDatabase 创建 SQLite 数据库实例
func NewSQLiteDatabase(dbPath string, debug bool) *SQLiteDatabase {
	return &SQLiteDatabase{
		dialect: database.NewSQLiteDialect(),
		dbPath:  dbPath,
		debug:   debug,
	}
}

// Init 初始化数据库连接，启用 WAL 模式提升并发性能
func (s *SQLiteDatabase) Init() error {
	dsn := fmt.Sprintf("%s?_journal_mode=WAL&_busy_timeout=5000&_foreign_keys=on", s.dbPath)
	db, err := sqlx.Open("sqlite3", dsn)
	if err != nil {
		return fmt.Errorf("打开 SQLite 数据库失败: %w", err)
	}

	if err := db.Ping(); err != nil {
		return fmt.Errorf("连接 SQLite 数据库失败: %w", err)
	}

	// SQLite 单文件，限制并发写入
	db.SetMaxOpenConns(1)
	db.SetMaxIdleConns(1)

	s.db = db
	return nil
}

// GetDB 获取 sqlx.DB 实例
func (s *SQLiteDatabase) GetDB() *sqlx.DB {
	return s.db
}

// GetDialect 获取方言
func (s *SQLiteDatabase) GetDialect() database.IDialect {
	return s.dialect
}

// Close 关闭数据库连接
func (s *SQLiteDatabase) Close() error {
	if s.db != nil {
		return s.db.Close()
	}
	return nil
}

// Ping 检查数据库连接
func (s *SQLiteDatabase) Ping(ctx context.Context) error {
	if s.db == nil {
		return fmt.Errorf("数据库未初始化")
	}
	return s.db.PingContext(ctx)
}

// BeginTx 开始事务
func (s *SQLiteDatabase) BeginTx(ctx context.Context, opts *sql.TxOptions) (*sqlx.Tx, error) {
	return s.db.BeginTxx(ctx, opts)
}

// ExecContext 执行 SQL
func (s *SQLiteDatabase) ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error) {
	if s.debug {
		fmt.Printf("[SQLite] Exec: %s\nArgs: %v\n", query, args)
	}
	return s.db.ExecContext(ctx, query, args...)
}

// QueryContext 查询多条记录
func (s *SQLiteDatabase) QueryContext(ctx context.Context, query string, args ...interface{}) (*sql.Rows, error) {
	if s.debug {
		fmt.Printf("[SQLite] Query: %s\nArgs: %v\n", query, args)
	}
	return s.db.QueryContext(ctx, query, args...)
}

// QueryRowContext 查询单条记录
func (s *SQLiteDatabase) QueryRowContext(ctx context.Context, query string, args ...interface{}) *sql.Row {
	if s.debug {
		fmt.Printf("[SQLite] QueryRow: %s\nArgs: %v\n", query, args)
	}
	return s.db.QueryRowContext(ctx, query, args...)
}

// SelectContext 查询并映射到切片
func (s *SQLiteDatabase) SelectContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error {
	if s.debug {
		fmt.Printf("[SQLite] Select: %s\nArgs: %v\n", query, args)
	}
	return s.db.SelectContext(ctx, dest, query, args...)
}

// GetContext 查询并映射到单个结构体
func (s *SQLiteDatabase) GetContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error {
	if s.debug {
		fmt.Printf("[SQLite] Get: %s\nArgs: %v\n", query, args)
	}
	return s.db.GetContext(ctx, dest, query, args...)
}

// NamedExecContext 执行命名参数 SQL
func (s *SQLiteDatabase) NamedExecContext(ctx context.Context, query string, arg interface{}) (sql.Result, error) {
	if s.debug {
		fmt.Printf("[SQLite] NamedExec: %s\nArg: %v\n", query, arg)
	}
	return s.db.NamedExecContext(ctx, query, arg)
}

// PreparexContext 预编译 SQL
func (s *SQLiteDatabase) PreparexContext(ctx context.Context, query string) (*sqlx.Stmt, error) {
	if s.debug {
		fmt.Printf("[SQLite] Prepare: %s\n", query)
	}
	return s.db.PreparexContext(ctx, query)
}
