package database

import (
	"context"

	"github.com/jmoiron/sqlx"
)

// IRepository 基础 Repository 接口
type IRepository interface {
	// GetDB 获取数据库连接
	GetDB() *sqlx.DB

	// GetDialect 获取方言
	GetDialect() IDialect

	// GetBuilder 获取 SQL 构建器
	GetBuilder() *Builder

	// WithTransaction 在事务中执行操作
	WithTransaction(ctx context.Context, fn func(tx *sqlx.Tx) error) error
}

// BaseRepository 基础 Repository 实现
type BaseRepository struct {
	db      *sqlx.DB
	dialect IDialect
	builder *Builder
}

// NewBaseRepository 创建基础 Repository
func NewBaseRepository(db *sqlx.DB, dialect IDialect) *BaseRepository {
	return &BaseRepository{
		db:      db,
		dialect: dialect,
		builder: NewBuilder(dialect),
	}
}

// GetDB 获取数据库连接
func (r *BaseRepository) GetDB() *sqlx.DB {
	return r.db
}

// GetDialect 获取方言
func (r *BaseRepository) GetDialect() IDialect {
	return r.dialect
}

// GetBuilder 获取 SQL 构建器
func (r *BaseRepository) GetBuilder() *Builder {
	return r.builder
}

// WithTransaction 在事务中执行操作，出现 panic 或错误时自动回滚
func (r *BaseRepository) WithTransaction(ctx context.Context, fn func(tx *sqlx.Tx) error) error {
	tx, err := r.db.BeginTxx(ctx, nil)
	if err != nil {
		return err
	}

	defer func() {
		if p := recover(); p != nil {
			_ = tx.Rollback()
			panic(p)
		}
	}()

	if err := fn(tx); err != nil {
		_ = tx.Rollback()
		return err
	}

	return tx.Commit()
}
