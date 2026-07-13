package postgresql

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/jmoiron/sqlx"
	_ "github.com/lib/pq"

	"power-claw-bot/common/database"
)

// PostgreSQLDatabase PostgreSQL 数据库实现
type PostgreSQLDatabase struct {
	db      *sqlx.DB
	dialect *database.PostgreSQLDialect
	connStr string
	debug   bool
}

// NewPostgreSQLDatabase 创建 PostgreSQL 数据库实例
func NewPostgreSQLDatabase(connStr string, debug bool) *PostgreSQLDatabase {
	return &PostgreSQLDatabase{
		dialect: database.NewPostgreSQLDialect(),
		connStr: connStr,
		debug:   debug,
	}
}

// Init 初始化数据库连接
func (p *PostgreSQLDatabase) Init(maxOpenConns, maxIdleConns, connMaxLifetime int) error {
	db, err := sqlx.Open("postgres", p.connStr)
	if err != nil {
		return fmt.Errorf("打开 PostgreSQL 数据库失败: %w", err)
	}

	if maxOpenConns > 0 {
		db.SetMaxOpenConns(maxOpenConns)
	} else {
		db.SetMaxOpenConns(25)
	}
	if maxIdleConns > 0 {
		db.SetMaxIdleConns(maxIdleConns)
	} else {
		db.SetMaxIdleConns(5)
	}
	if connMaxLifetime > 0 {
		db.SetConnMaxLifetime(time.Duration(connMaxLifetime) * time.Second)
	}

	if err := db.Ping(); err != nil {
		return fmt.Errorf("连接 PostgreSQL 数据库失败: %w", err)
	}

	p.db = db
	return nil
}

// GetDB 获取 sqlx.DB 实例
func (p *PostgreSQLDatabase) GetDB() *sqlx.DB {
	return p.db
}

// GetDialect 获取方言
func (p *PostgreSQLDatabase) GetDialect() database.IDialect {
	return p.dialect
}

// Close 关闭数据库连接
func (p *PostgreSQLDatabase) Close() error {
	if p.db != nil {
		return p.db.Close()
	}
	return nil
}

// Ping 检查数据库连接
func (p *PostgreSQLDatabase) Ping(ctx context.Context) error {
	if p.db == nil {
		return fmt.Errorf("数据库未初始化")
	}
	return p.db.PingContext(ctx)
}

// BeginTx 开始事务
func (p *PostgreSQLDatabase) BeginTx(ctx context.Context, opts *sql.TxOptions) (*sqlx.Tx, error) {
	return p.db.BeginTxx(ctx, opts)
}

// ExecContext 执行 SQL
func (p *PostgreSQLDatabase) ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error) {
	if p.debug {
		fmt.Printf("[PostgreSQL] Exec: %s\nArgs: %v\n", query, args)
	}
	return p.db.ExecContext(ctx, query, args...)
}

// QueryContext 查询多条记录
func (p *PostgreSQLDatabase) QueryContext(ctx context.Context, query string, args ...interface{}) (*sql.Rows, error) {
	if p.debug {
		fmt.Printf("[PostgreSQL] Query: %s\nArgs: %v\n", query, args)
	}
	return p.db.QueryContext(ctx, query, args...)
}

// QueryRowContext 查询单条记录
func (p *PostgreSQLDatabase) QueryRowContext(ctx context.Context, query string, args ...interface{}) *sql.Row {
	if p.debug {
		fmt.Printf("[PostgreSQL] QueryRow: %s\nArgs: %v\n", query, args)
	}
	return p.db.QueryRowContext(ctx, query, args...)
}

// SelectContext 查询并映射到切片
func (p *PostgreSQLDatabase) SelectContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error {
	if p.debug {
		fmt.Printf("[PostgreSQL] Select: %s\nArgs: %v\n", query, args)
	}
	return p.db.SelectContext(ctx, dest, query, args...)
}

// GetContext 查询并映射到单个结构体
func (p *PostgreSQLDatabase) GetContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error {
	if p.debug {
		fmt.Printf("[PostgreSQL] Get: %s\nArgs: %v\n", query, args)
	}
	return p.db.GetContext(ctx, dest, query, args...)
}

// NamedExecContext 执行命名参数 SQL
func (p *PostgreSQLDatabase) NamedExecContext(ctx context.Context, query string, arg interface{}) (sql.Result, error) {
	if p.debug {
		fmt.Printf("[PostgreSQL] NamedExec: %s\nArg: %v\n", query, arg)
	}
	return p.db.NamedExecContext(ctx, query, arg)
}

// PreparexContext 预编译 SQL
func (p *PostgreSQLDatabase) PreparexContext(ctx context.Context, query string) (*sqlx.Stmt, error) {
	if p.debug {
		fmt.Printf("[PostgreSQL] Prepare: %s\n", query)
	}
	return p.db.PreparexContext(ctx, query)
}
