package repositories

import (
	"context"
	"fmt"
	"time"

	sq "github.com/Masterminds/squirrel"
	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"

	"power-claw-bot/common/database"
)

// IEnvRepository 环境变量 Repository 接口
type IEnvRepository interface {
	// GetByID 根据 ID 获取环境变量
	GetByID(ctx context.Context, id string) (*EnvRow, error)

	// GetByKey 根据用户 ID 和 key 获取环境变量
	GetByKey(ctx context.Context, userID string, key string) (*EnvRow, error)

	// ListByUserID 获取用户的所有环境变量
	ListByUserID(ctx context.Context, userID string) ([]*EnvRow, error)

	// Create 创建环境变量
	Create(ctx context.Context, env *EnvRow) error

	// Update 更新环境变量
	Update(ctx context.Context, env *EnvRow) error

	// Delete 删除环境变量
	Delete(ctx context.Context, id string) error

	// DeleteByKey 根据用户 ID 和 key 删除环境变量
	DeleteByKey(ctx context.Context, userID string, key string) error

	// Upsert 创建或更新环境变量（如果已存在则更新）
	Upsert(ctx context.Context, userID string, key string, value string) error

	// BatchUpsert 批量创建或更新环境变量
	BatchUpsert(ctx context.Context, userID string, envs map[string]string) error
}

// envRepository 环境变量 Repository 实现
type envRepository struct {
	database.BaseRepository
}

// NewEnvRepository 创建环境变量 Repository
func NewEnvRepository(db *sqlx.DB, dialect database.IDialect) IEnvRepository {
	return &envRepository{
		BaseRepository: *database.NewBaseRepository(db, dialect),
	}
}

// GetByID 根据 ID 获取环境变量
func (r *envRepository) GetByID(ctx context.Context, id string) (*EnvRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("envs").Where(sq.Eq{"id": id}).ToSql()
	if err != nil {
		return nil, fmt.Errorf("构建查询失败: %w", err)
	}
	var row EnvRow
	if err := r.GetDB().GetContext(ctx, &row, query, args...); err != nil {
		return nil, fmt.Errorf("查询环境变量失败: %w", err)
	}
	return &row, nil
}

// GetByKey 根据用户 ID 和 key 获取环境变量
func (r *envRepository) GetByKey(ctx context.Context, userID string, key string) (*EnvRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("envs").
		Where(sq.Eq{"user_id": userID, "key": key}).
		ToSql()
	if err != nil {
		return nil, fmt.Errorf("构建查询失败: %w", err)
	}
	var row EnvRow
	if err := r.GetDB().GetContext(ctx, &row, query, args...); err != nil {
		return nil, fmt.Errorf("查询环境变量失败: %w", err)
	}
	return &row, nil
}

// ListByUserID 获取用户的所有环境变量
func (r *envRepository) ListByUserID(ctx context.Context, userID string) ([]*EnvRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("envs").
		Where(sq.Eq{"user_id": userID}).
		OrderBy("key ASC").
		ToSql()
	if err != nil {
		return nil, fmt.Errorf("构建查询失败: %w", err)
	}
	var rows []*EnvRow
	if err := r.GetDB().SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, fmt.Errorf("查询环境变量列表失败: %w", err)
	}
	return rows, nil
}

// Create 创建环境变量
func (r *envRepository) Create(ctx context.Context, env *EnvRow) error {
	b := r.GetBuilder()
	if env.ID == "" {
		env.ID = uuid.New().String()
	}
	now := time.Now().UnixMilli()
	env.CreatedAt = now
	env.UpdatedAt = now

	query, args, err := b.Insert("envs").
		Columns("id", "key", "value", "user_id", "created_at", "updated_at").
		Values(env.ID, env.Key, env.Value, env.UserID, env.CreatedAt, env.UpdatedAt).
		ToSql()
	if err != nil {
		return fmt.Errorf("构建插入语句失败: %w", err)
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}

// Update 更新环境变量
func (r *envRepository) Update(ctx context.Context, env *EnvRow) error {
	b := r.GetBuilder()
	env.UpdatedAt = time.Now().UnixMilli()

	query, args, err := b.Update("envs").
		Set("key", env.Key).
		Set("value", env.Value).
		Set("updated_at", env.UpdatedAt).
		Where(sq.Eq{"id": env.ID}).
		ToSql()
	if err != nil {
		return fmt.Errorf("构建更新语句失败: %w", err)
	}
	result, err := r.GetDB().ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return fmt.Errorf("环境变量不存在: %s", env.ID)
	}
	return nil
}

// Delete 删除环境变量
func (r *envRepository) Delete(ctx context.Context, id string) error {
	b := r.GetBuilder()
	query, args, err := b.Delete("envs").Where(sq.Eq{"id": id}).ToSql()
	if err != nil {
		return fmt.Errorf("构建删除语句失败: %w", err)
	}
	result, err := r.GetDB().ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return fmt.Errorf("环境变量不存在: %s", id)
	}
	return nil
}

// DeleteByKey 根据用户 ID 和 key 删除环境变量
func (r *envRepository) DeleteByKey(ctx context.Context, userID string, key string) error {
	b := r.GetBuilder()
	query, args, err := b.Delete("envs").
		Where(sq.Eq{"user_id": userID, "key": key}).
		ToSql()
	if err != nil {
		return fmt.Errorf("构建删除语句失败: %w", err)
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}

// Upsert 创建或更新环境变量（如果已存在则更新）
func (r *envRepository) Upsert(ctx context.Context, userID string, key string, value string) error {
	// 尝试获取现有记录
	existing, err := r.GetByKey(ctx, userID, key)
	if err != nil && existing == nil {
		// 不存在，创建新记录
		return r.Create(ctx, &EnvRow{
			Key:    key,
			Value:  value,
			UserID: userID,
		})
	}

	// 已存在，更新
	existing.Value = value
	return r.Update(ctx, existing)
}

// BatchUpsert 批量创建或更新环境变量
func (r *envRepository) BatchUpsert(ctx context.Context, userID string, envs map[string]string) error {
	for key, value := range envs {
		if err := r.Upsert(ctx, userID, key, value); err != nil {
			return fmt.Errorf("保存环境变量 %s 失败: %w", key, err)
		}
	}
	return nil
}
