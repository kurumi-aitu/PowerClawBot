package repositories

import (
	"context"
	"fmt"
	"time"

	sq "github.com/Masterminds/squirrel"
	"github.com/jmoiron/sqlx"

	"power-claw-bot/common/database"
)

// ISkillRepository 技能 Repository 接口
type ISkillRepository interface {
	GetByName(ctx context.Context, name string) (*SkillRow, error)
	ListAll(ctx context.Context) ([]*SkillRow, error)
	Create(ctx context.Context, skill *SkillRow) (int64, error)
	Update(ctx context.Context, skill *SkillRow) error
	Delete(ctx context.Context, name string) error
	SetEnabled(ctx context.Context, name string, enabled bool) error
}

// skillRepository 技能 Repository 实现
type skillRepository struct {
	database.BaseRepository
}

// NewSkillRepository 创建技能 Repository
func NewSkillRepository(db *sqlx.DB, dialect database.IDialect) ISkillRepository {
	return &skillRepository{
		BaseRepository: *database.NewBaseRepository(db, dialect),
	}
}

func (r *skillRepository) GetByName(ctx context.Context, name string) (*SkillRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("skills").Where(sq.Eq{"name": name}).ToSql()
	if err != nil {
		return nil, err
	}
	var row SkillRow
	if err := r.GetDB().GetContext(ctx, &row, query, args...); err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *skillRepository) ListAll(ctx context.Context) ([]*SkillRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("skills").OrderBy("name ASC").ToSql()
	if err != nil {
		return nil, err
	}
	var rows []*SkillRow
	if err := r.GetDB().SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *skillRepository) Create(ctx context.Context, skill *SkillRow) (int64, error) {
	b := r.GetBuilder()
	now := time.Now().UnixMilli()
	skill.CreatedAt = now
	skill.UpdatedAt = now

	insertBuilder := b.Insert("skills").
		Columns("name", "description", "prompt", "root_dir", "skill_file_name", "is_global", "is_enabled", "created_at", "updated_at").
		Values(skill.Name, skill.Description, skill.Prompt, skill.RootDir, skill.SkillFileName, skill.IsGlobal, skill.IsEnabled, skill.CreatedAt, skill.UpdatedAt)

	// PostgreSQL 需要使用 RETURNING 子句获取插入的 ID
	if r.GetDialect().SupportsReturning() {
		query, args, err := insertBuilder.Suffix("RETURNING id").ToSql()
		if err != nil {
			return 0, err
		}
		var id int64
		if err := r.GetDB().GetContext(ctx, &id, query, args...); err != nil {
			return 0, err
		}
		return id, nil
	}

	query, args, err := insertBuilder.ToSql()
	if err != nil {
		return 0, err
	}
	result, err := r.GetDB().ExecContext(ctx, query, args...)
	if err != nil {
		return 0, err
	}
	return result.LastInsertId()
}

func (r *skillRepository) Update(ctx context.Context, skill *SkillRow) error {
	b := r.GetBuilder()
	skill.UpdatedAt = time.Now().UnixMilli()

	query, args, err := b.Update("skills").
		Set("description", skill.Description).
		Set("prompt", skill.Prompt).
		Set("root_dir", skill.RootDir).
		Set("skill_file_name", skill.SkillFileName).
		Set("is_global", skill.IsGlobal).
		Set("is_enabled", skill.IsEnabled).
		Set("updated_at", skill.UpdatedAt).
		Where(sq.Eq{"name": skill.Name}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}

func (r *skillRepository) Delete(ctx context.Context, name string) error {
	b := r.GetBuilder()
	query, args, err := b.Delete("skills").Where(sq.Eq{"name": name}).ToSql()
	if err != nil {
		return err
	}
	result, err := r.GetDB().ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return fmt.Errorf("技能不存在: %s", name)
	}
	return nil
}

func (r *skillRepository) SetEnabled(ctx context.Context, name string, enabled bool) error {
	b := r.GetBuilder()
	query, args, err := b.Update("skills").
		Set("is_enabled", enabled).
		Set("updated_at", time.Now().UnixMilli()).
		Where(sq.Eq{"name": name}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}
