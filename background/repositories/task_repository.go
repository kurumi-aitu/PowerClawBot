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

// TaskFilter 任务查询过滤器
type TaskFilter struct {
	UserID    *string
	Type      *string
	IsEnabled *bool
}

// ITaskRepository 用户任务 Repository 接口
type ITaskRepository interface {
	GetByID(ctx context.Context, id string) (*UserTaskRow, error)
	ListByUserID(ctx context.Context, userID string) ([]*UserTaskRow, error)
	ListAll(ctx context.Context, filter TaskFilter) ([]*UserTaskRow, error)
	Create(ctx context.Context, task *UserTaskRow) error
	Update(ctx context.Context, task *UserTaskRow) error
	Delete(ctx context.Context, id string) error
	UpdateLastRunAt(ctx context.Context, id string) error
}

// taskRepository 任务 Repository 实现
type taskRepository struct {
	database.BaseRepository
}

// NewTaskRepository 创建任务 Repository
func NewTaskRepository(db *sqlx.DB, dialect database.IDialect) ITaskRepository {
	return &taskRepository{
		BaseRepository: *database.NewBaseRepository(db, dialect),
	}
}

func (r *taskRepository) GetByID(ctx context.Context, id string) (*UserTaskRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("user_tasks").Where(sq.Eq{"id": id}).ToSql()
	if err != nil {
		return nil, fmt.Errorf("构建查询失败: %w", err)
	}
	var row UserTaskRow
	if err := r.GetDB().GetContext(ctx, &row, query, args...); err != nil {
		return nil, fmt.Errorf("查询任务失败: %w", err)
	}
	return &row, nil
}

func (r *taskRepository) ListByUserID(ctx context.Context, userID string) ([]*UserTaskRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("user_tasks").
		Where(sq.Eq{"user_id": userID}).
		OrderBy("created_at DESC").
		ToSql()
	if err != nil {
		return nil, err
	}
	var rows []*UserTaskRow
	if err := r.GetDB().SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *taskRepository) ListAll(ctx context.Context, filter TaskFilter) ([]*UserTaskRow, error) {
	b := r.GetBuilder()
	q := b.Select("*").From("user_tasks")

	if filter.UserID != nil {
		q = q.Where(sq.Eq{"user_id": *filter.UserID})
	}
	if filter.Type != nil {
		q = q.Where(sq.Eq{"type": *filter.Type})
	}
	if filter.IsEnabled != nil {
		q = q.Where(sq.Eq{"is_enabled": *filter.IsEnabled})
	}

	query, args, err := q.OrderBy("created_at DESC").ToSql()
	if err != nil {
		return nil, err
	}
	var rows []*UserTaskRow
	if err := r.GetDB().SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *taskRepository) Create(ctx context.Context, task *UserTaskRow) error {
	b := r.GetBuilder()
	if task.ID == "" {
		task.ID = uuid.New().String()
	}
	now := time.Now().UnixMilli()
	task.CreatedAt = now
	task.UpdatedAt = now

	query, args, err := b.Insert("user_tasks").
		Columns("id", "user_id", "name", "description", "type", "content", "is_enabled",
			"run_agent_name", "run_agent_type", "cron_expression", "is_once", "created_at", "updated_at").
		Values(task.ID, task.UserID, task.Name, task.Description, task.Type, task.Content, task.IsEnabled,
			task.RunAgentName, task.RunAgentType, task.CronExpression, task.IsOnce, task.CreatedAt, task.UpdatedAt).
		ToSql()
	if err != nil {
		return err
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}

func (r *taskRepository) Update(ctx context.Context, task *UserTaskRow) error {
	b := r.GetBuilder()
	task.UpdatedAt = time.Now().UnixMilli()

	query, args, err := b.Update("user_tasks").
		Set("name", task.Name).
		Set("description", task.Description).
		Set("type", task.Type).
		Set("content", task.Content).
		Set("is_enabled", task.IsEnabled).
		Set("run_agent_name", task.RunAgentName).
		Set("run_agent_type", task.RunAgentType).
		Set("cron_expression", task.CronExpression).
		Set("is_once", task.IsOnce).
		Set("updated_at", task.UpdatedAt).
		Where(sq.Eq{"id": task.ID}).
		ToSql()
	if err != nil {
		return err
	}
	result, err := r.GetDB().ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return fmt.Errorf("任务不存在: %s", task.ID)
	}
	return nil
}

func (r *taskRepository) Delete(ctx context.Context, id string) error {
	b := r.GetBuilder()
	query, args, err := b.Delete("user_tasks").Where(sq.Eq{"id": id}).ToSql()
	if err != nil {
		return err
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}

func (r *taskRepository) UpdateLastRunAt(ctx context.Context, id string) error {
	b := r.GetBuilder()
	query, args, err := b.Update("user_tasks").
		Set("last_run_at", time.Now().UnixMilli()).
		Where(sq.Eq{"id": id}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}
