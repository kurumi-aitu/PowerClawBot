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

// UserFilter 用户查询过滤器
type UserFilter struct {
	Role      *string
	IsEnabled *bool
	Keyword   *string
	Page      int
	PageSize  int
}

// IUserRepository 用户 Repository 接口
type IUserRepository interface {
	GetByID(ctx context.Context, id string) (*UserRow, error)
	GetByUsername(ctx context.Context, username string) (*UserRow, error)
	Create(ctx context.Context, user *UserRow) error
	Update(ctx context.Context, user *UserRow) error
	Delete(ctx context.Context, id string) error
	List(ctx context.Context, filter UserFilter) ([]*UserRow, int, error)
	ExistsByUsername(ctx context.Context, username string) (bool, error)
	UpdatePassword(ctx context.Context, id string, passwordHash string) error
	UpdateLastLogin(ctx context.Context, id string) error
}

// userRepository 用户 Repository 实现
type userRepository struct {
	database.BaseRepository
}

// NewUserRepository 创建用户 Repository
func NewUserRepository(db *sqlx.DB, dialect database.IDialect) IUserRepository {
	return &userRepository{
		BaseRepository: *database.NewBaseRepository(db, dialect),
	}
}

func (r *userRepository) GetByID(ctx context.Context, id string) (*UserRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("users").Where(sq.Eq{"id": id}).ToSql()
	if err != nil {
		return nil, fmt.Errorf("构建查询失败: %w", err)
	}
	var row UserRow
	if err := r.GetDB().GetContext(ctx, &row, query, args...); err != nil {
		return nil, fmt.Errorf("查询用户失败: %w", err)
	}
	return &row, nil
}

func (r *userRepository) GetByUsername(ctx context.Context, username string) (*UserRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("users").Where(sq.Eq{"username": username}).ToSql()
	if err != nil {
		return nil, fmt.Errorf("构建查询失败: %w", err)
	}
	var row UserRow
	if err := r.GetDB().GetContext(ctx, &row, query, args...); err != nil {
		return nil, fmt.Errorf("查询用户失败: %w", err)
	}
	return &row, nil
}

func (r *userRepository) Create(ctx context.Context, user *UserRow) error {
	b := r.GetBuilder()
	if user.ID == "" {
		user.ID = uuid.New().String()
	}
	now := time.Now().UnixMilli()
	user.CreatedAt = now
	user.UpdatedAt = now

	query, args, err := b.Insert("users").
		Columns("id", "username", "password_hash", "role", "tenant_id", "agent", "agent_type", "is_enabled", "created_at", "updated_at").
		Values(user.ID, user.Username, user.PasswordHash, user.Role, user.TenantID, user.Agent, user.AgentType, user.IsEnabled, user.CreatedAt, user.UpdatedAt).
		ToSql()
	if err != nil {
		return fmt.Errorf("构建插入语句失败: %w", err)
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}

func (r *userRepository) Update(ctx context.Context, user *UserRow) error {
	b := r.GetBuilder()
	user.UpdatedAt = time.Now().UnixMilli()

	query, args, err := b.Update("users").
		Set("username", user.Username).
		Set("role", user.Role).
		Set("tenant_id", user.TenantID).
		Set("agent", user.Agent).
		Set("agent_type", user.AgentType).
		Set("is_enabled", user.IsEnabled).
		Set("updated_at", user.UpdatedAt).
		Where(sq.Eq{"id": user.ID}).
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
		return fmt.Errorf("用户不存在: %s", user.ID)
	}
	return nil
}

func (r *userRepository) Delete(ctx context.Context, id string) error {
	b := r.GetBuilder()
	query, args, err := b.Delete("users").Where(sq.Eq{"id": id}).ToSql()
	if err != nil {
		return fmt.Errorf("构建删除语句失败: %w", err)
	}
	result, err := r.GetDB().ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return fmt.Errorf("用户不存在: %s", id)
	}
	return nil
}

func (r *userRepository) List(ctx context.Context, filter UserFilter) ([]*UserRow, int, error) {
	b := r.GetBuilder()

	baseQuery := b.Select("*").From("users")
	countQuery := b.Select("COUNT(*)").From("users")

	if filter.Role != nil {
		cond := sq.Eq{"role": *filter.Role}
		baseQuery = baseQuery.Where(cond)
		countQuery = countQuery.Where(cond)
	}
	if filter.IsEnabled != nil {
		cond := sq.Eq{"is_enabled": *filter.IsEnabled}
		baseQuery = baseQuery.Where(cond)
		countQuery = countQuery.Where(cond)
	}
	if filter.Keyword != nil && *filter.Keyword != "" {
		kw := "%" + *filter.Keyword + "%"
		cond := sq.Or{sq.Like{"username": kw}}
		baseQuery = baseQuery.Where(cond)
		countQuery = countQuery.Where(cond)
	}

	countSQL, countArgs, err := countQuery.ToSql()
	if err != nil {
		return nil, 0, fmt.Errorf("构建计数查询失败: %w", err)
	}
	var total int
	if err := r.GetDB().GetContext(ctx, &total, countSQL, countArgs...); err != nil {
		return nil, 0, err
	}

	baseQuery = baseQuery.OrderBy("created_at DESC")
	if filter.Page > 0 && filter.PageSize > 0 {
		baseQuery = baseQuery.
			Limit(uint64(filter.PageSize)).
			Offset(uint64((filter.Page - 1) * filter.PageSize))
	}

	query, args, err := baseQuery.ToSql()
	if err != nil {
		return nil, 0, fmt.Errorf("构建查询失败: %w", err)
	}
	var rows []*UserRow
	if err := r.GetDB().SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

func (r *userRepository) ExistsByUsername(ctx context.Context, username string) (bool, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("COUNT(*)").From("users").Where(sq.Eq{"username": username}).ToSql()
	if err != nil {
		return false, err
	}
	var count int
	if err := r.GetDB().GetContext(ctx, &count, query, args...); err != nil {
		return false, err
	}
	return count > 0, nil
}

func (r *userRepository) UpdatePassword(ctx context.Context, id string, passwordHash string) error {
	b := r.GetBuilder()
	query, args, err := b.Update("users").
		Set("password_hash", passwordHash).
		Set("updated_at", time.Now().UnixMilli()).
		Where(sq.Eq{"id": id}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}

func (r *userRepository) UpdateLastLogin(ctx context.Context, id string) error {
	b := r.GetBuilder()
	query, args, err := b.Update("users").
		Set("last_login_at", time.Now().UnixMilli()).
		Where(sq.Eq{"id": id}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}
