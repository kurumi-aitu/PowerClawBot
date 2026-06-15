package repositories

import (
	"context"
	"fmt"
	"time"

	sq "github.com/Masterminds/squirrel"
	"github.com/jmoiron/sqlx"

	"power-claw-bot/common/database"
)

// IMcpRepository MCP 服务 Repository 接口
type IMcpRepository interface {
	GetByName(ctx context.Context, name string) (*MCPServiceRow, error)
	ListAll(ctx context.Context) ([]*MCPServiceRow, error)
	Create(ctx context.Context, service *MCPServiceRow) (int64, error)
	Update(ctx context.Context, service *MCPServiceRow) error
	Delete(ctx context.Context, name string) error
}

// mcpRepository MCP 服务 Repository 实现
type mcpRepository struct {
	database.BaseRepository
}

// NewMcpRepository 创建 MCP 服务 Repository
func NewMcpRepository(db *sqlx.DB, dialect database.IDialect) IMcpRepository {
	return &mcpRepository{
		BaseRepository: *database.NewBaseRepository(db, dialect),
	}
}

func (r *mcpRepository) GetByName(ctx context.Context, name string) (*MCPServiceRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("mcp_services").Where(sq.Eq{"name": name}).ToSql()
	if err != nil {
		return nil, err
	}
	var row MCPServiceRow
	if err := r.GetDB().GetContext(ctx, &row, query, args...); err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *mcpRepository) ListAll(ctx context.Context) ([]*MCPServiceRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("mcp_services").OrderBy("name ASC").ToSql()
	if err != nil {
		return nil, err
	}
	var rows []*MCPServiceRow
	if err := r.GetDB().SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *mcpRepository) Create(ctx context.Context, service *MCPServiceRow) (int64, error) {
	b := r.GetBuilder()
	now := time.Now().UnixMilli()
	service.CreatedAt = now
	service.UpdatedAt = now

	query, args, err := b.Insert("mcp_services").
		Columns("id", "name", "description", "transport_type", "command", "args", "url",
			"headers", "env", "timeout", "shell", "dependency", "version", "is_enabled", "created_at", "updated_at").
		Values(service.ID, service.Name, service.Description, service.TransportType, service.Command, service.Args, service.URL,
			service.Headers, service.Env, service.Timeout, service.Shell, service.Dependency, service.Version,
			service.IsEnabled, service.CreatedAt, service.UpdatedAt).
		ToSql()
	if err != nil {
		return 0, err
	}
	result, err := r.GetDB().ExecContext(ctx, query, args...)
	if err != nil {
		return 0, err
	}
	return result.LastInsertId()
}

func (r *mcpRepository) Update(ctx context.Context, service *MCPServiceRow) error {
	b := r.GetBuilder()
	service.UpdatedAt = time.Now().UnixMilli()

	query, args, err := b.Update("mcp_services").
		Set("description", service.Description).
		Set("transport_type", service.TransportType).
		Set("command", service.Command).
		Set("args", service.Args).
		Set("url", service.URL).
		Set("headers", service.Headers).
		Set("env", service.Env).
		Set("timeout", service.Timeout).
		Set("shell", service.Shell).
		Set("dependency", service.Dependency).
		Set("version", service.Version).
		Set("is_enabled", service.IsEnabled).
		Set("updated_at", service.UpdatedAt).
		Where(sq.Eq{"name": service.Name}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}

func (r *mcpRepository) Delete(ctx context.Context, name string) error {
	b := r.GetBuilder()
	query, args, err := b.Delete("mcp_services").Where(sq.Eq{"name": name}).ToSql()
	if err != nil {
		return err
	}
	result, err := r.GetDB().ExecContext(ctx, query, args...)
	if err != nil {
		return err
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return fmt.Errorf("MCP 服务不存在: %s", name)
	}
	return nil
}
