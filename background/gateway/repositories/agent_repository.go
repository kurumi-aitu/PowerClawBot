package repositories

import (
	"context"
	"fmt"
	"time"

	sq "github.com/Masterminds/squirrel"
	"github.com/jmoiron/sqlx"

	"power-claw-bot/common/database"
)

// IAgentRepository 智能体 Repository 接口
type IAgentRepository interface {
	GetByName(ctx context.Context, name string) (*AgentRow, error)
	GetByID(ctx context.Context, id int64) (*AgentRow, error)
	ListAll(ctx context.Context) ([]*AgentRow, error)
	Create(ctx context.Context, agent *AgentRow) (int64, error)
	Update(ctx context.Context, agent *AgentRow) error
	Delete(ctx context.Context, name string) error

	// 关联关系操作
	SetTools(ctx context.Context, agentID int64, toolNames []string) error
	GetTools(ctx context.Context, agentID int64) ([]string, error)
	SetSkills(ctx context.Context, agentID int64, skillNames []string) error
	GetSkills(ctx context.Context, agentID int64) ([]string, error)
	SetModels(ctx context.Context, agentID int64, modelIDs []string) error
	GetModels(ctx context.Context, agentID int64) ([]string, error)
	SetSubAgents(ctx context.Context, agentID int64, subAgentNames []string) error
	GetSubAgents(ctx context.Context, agentID int64) ([]string, error)
	SetKnowledgeIDs(ctx context.Context, agentID int64, knowledgeIDs []string) error
	GetKnowledgeIDs(ctx context.Context, agentID int64) ([]string, error)

	// 智能体组操作
	GetGroupByName(ctx context.Context, name string) (*AgentGroupRow, error)
	ListAllGroups(ctx context.Context) ([]*AgentGroupRow, error)
	CreateGroup(ctx context.Context, group *AgentGroupRow) (int64, error)
	UpdateGroup(ctx context.Context, group *AgentGroupRow) error
	DeleteGroup(ctx context.Context, name string) error
	SetGroupMembers(ctx context.Context, groupID int64, memberNames []string) error
	GetGroupMembers(ctx context.Context, groupID int64) ([]string, error)
}

// agentRepository 智能体 Repository 实现
type agentRepository struct {
	database.BaseRepository
}

// NewAgentRepository 创建智能体 Repository
func NewAgentRepository(db *sqlx.DB, dialect database.IDialect) IAgentRepository {
	return &agentRepository{
		BaseRepository: *database.NewBaseRepository(db, dialect),
	}
}

func (r *agentRepository) GetByName(ctx context.Context, name string) (*AgentRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("agents").Where(sq.Eq{"name": name}).ToSql()
	if err != nil {
		return nil, err
	}
	var row AgentRow
	if err := r.GetDB().GetContext(ctx, &row, query, args...); err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *agentRepository) GetByID(ctx context.Context, id int64) (*AgentRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("agents").Where(sq.Eq{"id": id}).ToSql()
	if err != nil {
		return nil, err
	}
	var row AgentRow
	if err := r.GetDB().GetContext(ctx, &row, query, args...); err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *agentRepository) ListAll(ctx context.Context) ([]*AgentRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("agents").OrderBy("name ASC").ToSql()
	if err != nil {
		return nil, err
	}
	var rows []*AgentRow
	if err := r.GetDB().SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *agentRepository) Create(ctx context.Context, agent *AgentRow) (int64, error) {
	b := r.GetBuilder()
	now := time.Now().UnixMilli()
	agent.CreatedAt = now
	agent.UpdatedAt = now

	query, args, err := b.Insert("agents").
		Columns("name", "description", "system_prompt", "temperature",
			"allow_all_agents", "allow_all_tools", "allow_all_skills",
			"is_enable_load_agent_doc", "is_enabled", "is_fake", "created_at", "updated_at").
		Values(agent.Name, agent.Description, agent.SystemPrompt, agent.Temperature,
			agent.AllowAllAgents, agent.AllowAllTools, agent.AllowAllSkills,
			agent.IsEnableLoadAgentDoc, agent.IsEnabled, agent.IsFake, agent.CreatedAt, agent.UpdatedAt).
		ToSql()
	if err != nil {
		return 0, err
	}
	result, err := r.GetDB().ExecContext(ctx, query, args...)
	if err != nil {
		return 0, err
	}
	id, err := result.LastInsertId()
	return id, err
}

func (r *agentRepository) Update(ctx context.Context, agent *AgentRow) error {
	b := r.GetBuilder()
	agent.UpdatedAt = time.Now().UnixMilli()

	query, args, err := b.Update("agents").
		Set("description", agent.Description).
		Set("system_prompt", agent.SystemPrompt).
		Set("temperature", agent.Temperature).
		Set("allow_all_agents", agent.AllowAllAgents).
		Set("allow_all_tools", agent.AllowAllTools).
		Set("allow_all_skills", agent.AllowAllSkills).
		Set("is_enable_load_agent_doc", agent.IsEnableLoadAgentDoc).
		Set("is_enabled", agent.IsEnabled).
		Set("is_fake", agent.IsFake).
		Set("updated_at", agent.UpdatedAt).
		Where(sq.Eq{"name": agent.Name}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}

func (r *agentRepository) Delete(ctx context.Context, name string) error {
	// 先获取 ID 以级联删除关联数据
	row, err := r.GetByName(ctx, name)
	if err != nil {
		return fmt.Errorf("智能体不存在: %s", name)
	}

	return r.WithTransaction(ctx, func(tx *sqlx.Tx) error {
		for _, table := range []string{"agent_tools", "agent_skills", "agent_models", "agent_sub_agents", "agent_knowledge"} {
			if _, err := tx.ExecContext(ctx, fmt.Sprintf("DELETE FROM %s WHERE agent_id = ?", table), row.ID); err != nil {
				return err
			}
		}
		_, err := tx.ExecContext(ctx, "DELETE FROM agents WHERE name = ?", name)
		return err
	})
}

// setStringRelation 通用的字符串列表关联替换（删除旧的再插入新的）
func (r *agentRepository) setStringRelation(ctx context.Context, table, agentIDCol, nameCol string, agentID int64, names []string) error {
	return r.WithTransaction(ctx, func(tx *sqlx.Tx) error {
		if _, err := tx.ExecContext(ctx, fmt.Sprintf("DELETE FROM %s WHERE %s = ?", table, agentIDCol), agentID); err != nil {
			return err
		}
		for _, name := range names {
			if _, err := tx.ExecContext(ctx, fmt.Sprintf("INSERT OR IGNORE INTO %s (%s, %s) VALUES (?, ?)", table, agentIDCol, nameCol), agentID, name); err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *agentRepository) getStringRelation(ctx context.Context, table, agentIDCol, nameCol string, agentID int64) ([]string, error) {
	var names []string
	if err := r.GetDB().SelectContext(ctx, &names, fmt.Sprintf("SELECT %s FROM %s WHERE %s = ?", nameCol, table, agentIDCol), agentID); err != nil {
		return nil, err
	}
	return names, nil
}

func (r *agentRepository) SetTools(ctx context.Context, agentID int64, names []string) error {
	return r.setStringRelation(ctx, "agent_tools", "agent_id", "tool_name", agentID, names)
}
func (r *agentRepository) GetTools(ctx context.Context, agentID int64) ([]string, error) {
	return r.getStringRelation(ctx, "agent_tools", "agent_id", "tool_name", agentID)
}
func (r *agentRepository) SetSkills(ctx context.Context, agentID int64, names []string) error {
	return r.setStringRelation(ctx, "agent_skills", "agent_id", "skill_name", agentID, names)
}
func (r *agentRepository) GetSkills(ctx context.Context, agentID int64) ([]string, error) {
	return r.getStringRelation(ctx, "agent_skills", "agent_id", "skill_name", agentID)
}
func (r *agentRepository) SetModels(ctx context.Context, agentID int64, ids []string) error {
	return r.setStringRelation(ctx, "agent_models", "agent_id", "model_id", agentID, ids)
}
func (r *agentRepository) GetModels(ctx context.Context, agentID int64) ([]string, error) {
	return r.getStringRelation(ctx, "agent_models", "agent_id", "model_id", agentID)
}
func (r *agentRepository) SetSubAgents(ctx context.Context, agentID int64, names []string) error {
	return r.setStringRelation(ctx, "agent_sub_agents", "agent_id", "sub_agent_name", agentID, names)
}
func (r *agentRepository) GetSubAgents(ctx context.Context, agentID int64) ([]string, error) {
	return r.getStringRelation(ctx, "agent_sub_agents", "agent_id", "sub_agent_name", agentID)
}
func (r *agentRepository) SetKnowledgeIDs(ctx context.Context, agentID int64, ids []string) error {
	return r.setStringRelation(ctx, "agent_knowledge", "agent_id", "knowledge_id", agentID, ids)
}
func (r *agentRepository) GetKnowledgeIDs(ctx context.Context, agentID int64) ([]string, error) {
	return r.getStringRelation(ctx, "agent_knowledge", "agent_id", "knowledge_id", agentID)
}

func (r *agentRepository) GetGroupByName(ctx context.Context, name string) (*AgentGroupRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("agent_groups").Where(sq.Eq{"name": name}).ToSql()
	if err != nil {
		return nil, err
	}
	var row AgentGroupRow
	if err := r.GetDB().GetContext(ctx, &row, query, args...); err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *agentRepository) ListAllGroups(ctx context.Context) ([]*AgentGroupRow, error) {
	b := r.GetBuilder()
	query, args, err := b.Select("*").From("agent_groups").OrderBy("name ASC").ToSql()
	if err != nil {
		return nil, err
	}
	var rows []*AgentGroupRow
	if err := r.GetDB().SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *agentRepository) CreateGroup(ctx context.Context, group *AgentGroupRow) (int64, error) {
	b := r.GetBuilder()
	now := time.Now().UnixMilli()
	group.CreatedAt = now
	group.UpdatedAt = now

	query, args, err := b.Insert("agent_groups").
		Columns("name", "description", "entry_agent", "created_at", "updated_at").
		Values(group.Name, group.Description, group.EntryAgent, group.CreatedAt, group.UpdatedAt).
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

func (r *agentRepository) UpdateGroup(ctx context.Context, group *AgentGroupRow) error {
	b := r.GetBuilder()
	group.UpdatedAt = time.Now().UnixMilli()

	query, args, err := b.Update("agent_groups").
		Set("description", group.Description).
		Set("entry_agent", group.EntryAgent).
		Set("updated_at", group.UpdatedAt).
		Where(sq.Eq{"name": group.Name}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = r.GetDB().ExecContext(ctx, query, args...)
	return err
}

func (r *agentRepository) DeleteGroup(ctx context.Context, name string) error {
	row, err := r.GetGroupByName(ctx, name)
	if err != nil {
		return fmt.Errorf("智能体组不存在: %s", name)
	}
	return r.WithTransaction(ctx, func(tx *sqlx.Tx) error {
		if _, err := tx.ExecContext(ctx, "DELETE FROM agent_group_members WHERE group_id = ?", row.ID); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, "DELETE FROM agent_groups WHERE name = ?", name)
		return err
	})
}

func (r *agentRepository) SetGroupMembers(ctx context.Context, groupID int64, memberNames []string) error {
	return r.WithTransaction(ctx, func(tx *sqlx.Tx) error {
		if _, err := tx.ExecContext(ctx, "DELETE FROM agent_group_members WHERE group_id = ?", groupID); err != nil {
			return err
		}
		for _, name := range memberNames {
			if _, err := tx.ExecContext(ctx, "INSERT OR IGNORE INTO agent_group_members (group_id, agent_name) VALUES (?, ?)", groupID, name); err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *agentRepository) GetGroupMembers(ctx context.Context, groupID int64) ([]string, error) {
	var names []string
	if err := r.GetDB().SelectContext(ctx, &names, "SELECT agent_name FROM agent_group_members WHERE group_id = ?", groupID); err != nil {
		return nil, err
	}
	return names, nil
}
