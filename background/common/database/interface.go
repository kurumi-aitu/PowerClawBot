package database

import (
	"context"
	"database/sql"

	"github.com/jmoiron/sqlx"
)

// IDatabase 数据库接口，封装 sqlx.DB 提供统一的数据库操作接口
type IDatabase interface {
	// GetDB 获取 sqlx.DB 实例
	GetDB() *sqlx.DB

	// GetDialect 获取数据库方言
	GetDialect() IDialect

	// Close 关闭数据库连接
	Close() error

	// Ping 检查数据库连接
	Ping(ctx context.Context) error

	// BeginTx 开始事务
	BeginTx(ctx context.Context, opts *sql.TxOptions) (*sqlx.Tx, error)

	// ExecContext 执行 SQL（INSERT/UPDATE/DELETE）
	ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error)

	// QueryContext 查询多条记录
	QueryContext(ctx context.Context, query string, args ...interface{}) (*sql.Rows, error)

	// QueryRowContext 查询单条记录
	QueryRowContext(ctx context.Context, query string, args ...interface{}) *sql.Row

	// SelectContext 查询并映射到切片
	SelectContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error

	// GetContext 查询并映射到单个结构体
	GetContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error

	// NamedExecContext 执行命名参数 SQL
	NamedExecContext(ctx context.Context, query string, arg interface{}) (sql.Result, error)

	// PreparexContext 预编译 SQL
	PreparexContext(ctx context.Context, query string) (*sqlx.Stmt, error)
}

// ITransaction 事务接口
type ITransaction interface {
	// Commit 提交事务
	Commit() error

	// Rollback 回滚事务
	Rollback() error

	// ExecContext 在事务中执行 SQL
	ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error)

	// SelectContext 在事务中查询并映射到切片
	SelectContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error

	// GetContext 在事务中查询并映射到单个结构体
	GetContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error
}
