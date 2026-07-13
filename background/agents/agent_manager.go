package agents

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/database"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"strings"
	"sync"
	"time"

	sq "github.com/Masterminds/squirrel"
	"github.com/jmoiron/sqlx"
)

// agentRow 智能体数据库行（对应 agents 表）
type agentRow struct {
	ID                   int64   `db:"id"`
	Name                 string  `db:"name"`
	Description          *string `db:"description"`
	SystemPrompt         *string `db:"system_prompt"`
	Temperature          float64 `db:"temperature"`
	AllowAllAgents       bool    `db:"allow_all_agents"`
	AllowAllTools        bool    `db:"allow_all_tools"`
	AllowAllSkills       bool    `db:"allow_all_skills"`
	IsEnableLoadAgentDoc bool    `db:"is_enable_load_agent_doc"`
	IsEnabled            bool    `db:"is_enabled"`
	IsFake               bool    `db:"is_fake"`
	CreatedAt            int64   `db:"created_at"`
	UpdatedAt            int64   `db:"updated_at"`
}

// agentGroupRow 智能体组数据库行（对应 agent_groups 表）
type agentGroupRow struct {
	ID          int64   `db:"id"`
	Name        string  `db:"name"`
	Description *string `db:"description"`
	EntryAgent  string  `db:"entry_agent"`
	CreatedAt   int64   `db:"created_at"`
	UpdatedAt   int64   `db:"updated_at"`
}

// AgentManager 智能体管理器实现（数据库版本）
type AgentManager struct {
	db     database.IDatabase
	config interfaces.IPowerClawConfig
	logger interfaces.ILogger
	// 内存缓存
	agents []messages.Agent
	groups []messages.AgentGroup
	mu     sync.Mutex
}

// NewAgentManager 创建智能体管理器
func NewAgentManager() *AgentManager {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	db := serverids.GetDataBase()

	return &AgentManager{
		db:     db,
		config: config,
		logger: logger,
		agents: make([]messages.Agent, 0),
		groups: make([]messages.AgentGroup, 0),
	}
}

// LoadAgentsToMemory 从数据库加载智能体到内存
// 如果 IsInitDatabase 为 false，则从本地 agents 目录加载智能体到数据库
func (am *AgentManager) LoadAgentsToMemory() error {
	ctx := context.Background()
	b := database.NewBuilder(am.db.GetDialect())

	// 检查是否需要从本地目录初始化数据库
	if !am.config.GetIsInitDatabase() {
		if am.logger != nil {
			am.logger.Info("[AgentManager] 首次初始化，从本地目录加载智能体...")
		}
		if err := am.loadAgentsFromDirectory(); err != nil {
			if am.logger != nil {
				am.logger.Error("[AgentManager] 从本地目录加载智能体失败", err)
			}
			// 不返回错误，允许继续启动
		}
	}

	// 加载所有智能体到内存
	query, args, err := b.Select("*").From("agents").OrderBy("name ASC").ToSql()
	if err != nil {
		return err
	}
	var agentRows []*agentRow
	if err := am.db.SelectContext(ctx, &agentRows, query, args...); err != nil {
		return fmt.Errorf("加载智能体失败: %w", err)
	}

	for _, row := range agentRows {
		agent := agentRowToMessage(row)
		// 加载关联关系
		am.loadAgentRelations(ctx, row.ID, &agent)
		am.agents = append(am.agents, agent)
	}

	// 加载所有智能体组
	groupQuery, groupArgs, err := b.Select("*").From("agent_groups").OrderBy("name ASC").ToSql()
	if err != nil {
		return err
	}
	var groupRows []*agentGroupRow
	if err := am.db.SelectContext(ctx, &groupRows, groupQuery, groupArgs...); err != nil {
		return fmt.Errorf("加载智能体组失败: %w", err)
	}

	for _, row := range groupRows {
		group := agentGroupRowToMessage(row)
		members, _ := am.dbGetStringList(ctx, "agent_group_members", "group_id", "agent_name", row.ID)
		group.Members = members
		am.groups = append(am.groups, group)
	}

	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("[AgentManager] 加载 %d 个智能体, %d 个组", len(am.agents), len(am.groups)))
	}
	return nil
}

// loadAgentsFromDirectory 从本地 agents 目录加载智能体到数据库
func (am *AgentManager) loadAgentsFromDirectory() error {
	// 获取 rootDir
	rootDir := am.config.GetRootDir()
	agentsDir := filepath.Join(rootDir, "agents")

	// 检查 agents 目录是否存在
	if _, err := os.Stat(agentsDir); os.IsNotExist(err) {
		if am.logger != nil {
			am.logger.Info(fmt.Sprintf("[AgentManager] 智能体目录不存在: %s", agentsDir))
		}
		return nil
	}

	// 读取 agents 目录下的子目录
	entries, err := os.ReadDir(agentsDir)
	if err != nil {
		return fmt.Errorf("读取智能体目录失败: %w", err)
	}

	loadedCount := 0
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}

		agentDir := filepath.Join(agentsDir, entry.Name())
		agent, err := LoadAgent(agentDir)
		if err != nil {
			if am.logger != nil {
				am.logger.Error(fmt.Sprintf("[AgentManager] 加载智能体 %s 失败", entry.Name()), err)
			}
			continue
		}

		// 跳过没有名称的智能体
		if agent.Name == "" {
			continue
		}

		// 保存到数据库
		if _, err := am.createAgentInDB(agent); err != nil {
			if am.logger != nil {
				am.logger.Error(fmt.Sprintf("[AgentManager] 保存智能体 %s 到数据库失败", agent.Name), err)
			}
			continue
		}

		loadedCount++
		if am.logger != nil {
			am.logger.Info(fmt.Sprintf("[AgentManager] 已从目录加载智能体: %s", agent.Name))
		}
	}

	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("[AgentManager] 从本地目录加载了 %d 个智能体", loadedCount))
	}
	return nil
}

// createAgentInDB 在数据库中创建智能体（如果已存在则更新）
func (am *AgentManager) createAgentInDB(agent messages.Agent) (*messages.Agent, error) {
	ctx := context.Background()
	now := time.Now().UnixMilli()

	var desc, sysPrompt *string
	if agent.Describe != "" {
		desc = &agent.Describe
	}
	if agent.SystemPrompt != "" {
		sysPrompt = &agent.SystemPrompt
	}

	// 检查是否已存在同名智能体
	existingID, err := am.dbGetAgentID(ctx, agent.Name)
	if err == nil && existingID > 0 {
		// 已存在，更新
		b := database.NewBuilder(am.db.GetDialect())
		query, args, err := b.Update("agents").
			Set("description", desc).
			Set("system_prompt", sysPrompt).
			Set("temperature", agent.Temperature).
			Set("allow_all_agents", agent.AllowAllAgents).
			Set("allow_all_tools", agent.AllowAllTools).
			Set("allow_all_skills", agent.AllowAllSkills).
			Set("is_enable_load_agent_doc", agent.IsEnableLoadAgentDoc).
			Set("is_enabled", agent.IsEnabled).
			Set("is_fake", agent.IsFake).
			Set("updated_at", now).
			Where(sq.Eq{"name": agent.Name}).
			ToSql()
		if err != nil {
			return nil, err
		}
		if _, err := am.db.ExecContext(ctx, query, args...); err != nil {
			return nil, err
		}

		// 更新关联关系
		if err := am.dbSetRelations(ctx, existingID, agent); err != nil {
			if am.logger != nil {
				am.logger.Error(fmt.Sprintf("[AgentManager] 更新智能体 %s 关联关系失败", agent.Name), err)
			}
		}

		if am.logger != nil {
			am.logger.Info(fmt.Sprintf("[AgentManager] 智能体已更新: %s", agent.Name))
		}
		return &agent, nil
	}

	// 不存在，创建
	b := database.NewBuilder(am.db.GetDialect())
	insertBuilder := b.Insert("agents").
		Columns("name", "description", "system_prompt", "temperature",
			"allow_all_agents", "allow_all_tools", "allow_all_skills",
			"is_enable_load_agent_doc", "is_enabled", "is_fake", "created_at", "updated_at").
		Values(agent.Name, desc, sysPrompt, agent.Temperature,
			agent.AllowAllAgents, agent.AllowAllTools, agent.AllowAllSkills,
			agent.IsEnableLoadAgentDoc, agent.IsEnabled, agent.IsFake, now, now)

	var agentID int64
	// PostgreSQL 需要使用 RETURNING 子句获取插入的 ID
	if am.db.GetDialect().SupportsReturning() {
		query, args, err := insertBuilder.Suffix("RETURNING id").ToSql()
		if err != nil {
			return nil, err
		}
		if err := am.db.GetContext(ctx, &agentID, query, args...); err != nil {
			return nil, err
		}
	} else {
		query, args, err := insertBuilder.ToSql()
		if err != nil {
			return nil, err
		}
		result, err := am.db.ExecContext(ctx, query, args...)
		if err != nil {
			return nil, err
		}
		agentID, err = result.LastInsertId()
		if err != nil {
			return nil, err
		}
	}

	// 保存关联关系
	if err := am.dbSetRelations(ctx, agentID, agent); err != nil {
		if am.logger != nil {
			am.logger.Error(fmt.Sprintf("[AgentManager] 保存智能体 %s 关联关系失败", agent.Name), err)
		}
	}

	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("[AgentManager] 智能体已创建: %s", agent.Name))
	}
	return &agent, nil
}

// loadAgentRelations 加载智能体关联关系（工具/技能/模型/子代理/知识库）
func (am *AgentManager) loadAgentRelations(ctx context.Context, agentID int64, agent *messages.Agent) {
	agent.Tools, _ = am.dbGetStringList(ctx, "agent_tools", "agent_id", "tool_name", agentID)
	agent.Skills, _ = am.dbGetStringList(ctx, "agent_skills", "agent_id", "skill_name", agentID)
	agent.Models, _ = am.dbGetStringList(ctx, "agent_models", "agent_id", "model_id", agentID)
	agent.SubAgents, _ = am.dbGetStringList(ctx, "agent_sub_agents", "agent_id", "sub_agent_name", agentID)
	agent.KnowledgeIds, _ = am.dbGetStringList(ctx, "agent_knowledge", "agent_id", "knowledge_id", agentID)
}

// GetAgents 获取已加载的智能体
func (am *AgentManager) GetAgents() []messages.Agent {
	am.mu.Lock()
	defer am.mu.Unlock()
	return am.agents
}

// GetAgent 获取智能体
func (am *AgentManager) GetAgent(agentName string) *messages.Agent {
	am.mu.Lock()
	defer am.mu.Unlock()
	for i := range am.agents {
		if am.agents[i].Name == agentName {
			return &am.agents[i]
		}
	}
	return nil
}

// GetEnabledAgents 获取所有启用的智能体
func (am *AgentManager) GetEnabledAgents() []messages.Agent {
	am.mu.Lock()
	defer am.mu.Unlock()
	var result []messages.Agent
	for _, agent := range am.agents {
		if agent.IsEnabled {
			result = append(result, agent)
		}
	}
	return result
}

// CreateAgent 创建智能体
func (am *AgentManager) CreateAgent(agent messages.Agent) (*messages.Agent, error) {
	am.mu.Lock()
	defer am.mu.Unlock()

	for _, a := range am.agents {
		if a.Name == agent.Name {
			return nil, fmt.Errorf("智能体 %s 已存在", agent.Name)
		}
	}

	ctx := context.Background()
	agentID, err := am.dbCreateAgent(ctx, agent)
	if err != nil {
		return nil, err
	}

	if err := am.dbSetRelations(ctx, agentID, agent); err != nil {
		return nil, err
	}

	am.agents = append(am.agents, agent)
	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("[AgentManager] 智能体已创建: %s", agent.Name))
	}
	return &agent, nil
}

// DeleteAgent 删除智能体
func (am *AgentManager) DeleteAgent(agentName string) error {
	am.mu.Lock()
	defer am.mu.Unlock()

	// 检查是否被组引用
	var refGroups []string
	for _, g := range am.groups {
		for _, member := range g.Members {
			if member == agentName {
				refGroups = append(refGroups, g.Name)
				break
			}
		}
	}
	if len(refGroups) > 0 {
		return fmt.Errorf("智能体 %s 被以下组引用，无法删除: %s", agentName, strings.Join(refGroups, ", "))
	}

	ctx := context.Background()
	if err := am.dbDeleteAgent(ctx, agentName); err != nil {
		return err
	}

	for i, a := range am.agents {
		if a.Name == agentName {
			am.agents = append(am.agents[:i], am.agents[i+1:]...)
			break
		}
	}

	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("[AgentManager] 智能体已删除: %s", agentName))
	}
	return nil
}

// UpdateAgent 更新智能体
func (am *AgentManager) UpdateAgent(agent messages.Agent) error {
	am.mu.Lock()
	defer am.mu.Unlock()

	ctx := context.Background()
	agentID, err := am.dbGetAgentID(ctx, agent.Name)
	if err != nil {
		return fmt.Errorf("智能体不存在: %s", agent.Name)
	}

	if err := am.dbUpdateAgent(ctx, agent); err != nil {
		return err
	}
	if err := am.dbSetRelations(ctx, agentID, agent); err != nil {
		return err
	}

	for i := range am.agents {
		if am.agents[i].Name == agent.Name {
			am.agents[i] = agent
			break
		}
	}

	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("[AgentManager] 智能体已更新: %s", agent.Name))
	}
	return nil
}

// DisableAgent 禁用智能体
func (am *AgentManager) DisableAgent(agentName string) error {
	return am.modifyState(agentName, false)
}

// EnableAgent 启用智能体
func (am *AgentManager) EnableAgent(agentName string) error {
	return am.modifyState(agentName, true)
}

func (am *AgentManager) modifyState(agentName string, isEnabled bool) error {
	am.mu.Lock()
	defer am.mu.Unlock()

	ctx := context.Background()
	b := database.NewBuilder(am.db.GetDialect())
	query, args, err := b.Update("agents").
		Set("is_enabled", isEnabled).
		Set("updated_at", time.Now().UnixMilli()).
		Where(sq.Eq{"name": agentName}).
		ToSql()
	if err != nil {
		return err
	}
	if _, err := am.db.ExecContext(ctx, query, args...); err != nil {
		return err
	}

	for i := range am.agents {
		if am.agents[i].Name == agentName {
			am.agents[i].IsEnabled = isEnabled
			break
		}
	}
	return nil
}

// GetSubAgents 获取子代理
func (am *AgentManager) GetSubAgents(agent messages.Agent) []messages.Agent {
	var result []messages.Agent
	for _, name := range agent.SubAgents {
		for i := range am.agents {
			if am.agents[i].Name == name {
				result = append(result, am.agents[i])
				break
			}
		}
	}
	return result
}

// GetGroups 获取所有智能体组
func (am *AgentManager) GetGroups() []messages.AgentGroup {
	am.mu.Lock()
	defer am.mu.Unlock()
	return am.groups
}

// GetGroup 获取指定智能体组
func (am *AgentManager) GetGroup(groupName string) *messages.AgentGroup {
	am.mu.Lock()
	defer am.mu.Unlock()
	for i := range am.groups {
		if am.groups[i].Name == groupName {
			return &am.groups[i]
		}
	}
	return nil
}

// CreateGroup 创建智能体组
func (am *AgentManager) CreateGroup(name string, describe string, entryAgent string) (*messages.AgentGroup, error) {
	am.mu.Lock()
	defer am.mu.Unlock()

	for _, g := range am.groups {
		if g.Name == name {
			return nil, fmt.Errorf("组 %s 已存在", name)
		}
	}

	ctx := context.Background()
	b := database.NewBuilder(am.db.GetDialect())
	now := time.Now().UnixMilli()
	descPtr := &describe
	query, args, err := b.Insert("agent_groups").
		Columns("name", "description", "entry_agent", "created_at", "updated_at").
		Values(name, descPtr, entryAgent, now, now).
		ToSql()
	if err != nil {
		return nil, err
	}
	if _, err := am.db.ExecContext(ctx, query, args...); err != nil {
		return nil, err
	}

	group := messages.AgentGroup{
		Name:       name,
		Describe:   describe,
		EntryAgent: entryAgent,
		Members:    []string{},
	}
	am.groups = append(am.groups, group)
	return &am.groups[len(am.groups)-1], nil
}

// DeleteGroup 删除智能体组
func (am *AgentManager) DeleteGroup(name string) error {
	am.mu.Lock()
	defer am.mu.Unlock()

	ctx := context.Background()
	dialect := am.db.GetDialect()
	placeholder1 := dialect.Placeholder(1)

	// 获取 group id
	var groupID int64
	if err := am.db.GetContext(ctx, &groupID, fmt.Sprintf("SELECT id FROM agent_groups WHERE name = %s", placeholder1), name); err != nil {
		return fmt.Errorf("组不存在: %s", name)
	}

	if _, err := am.db.ExecContext(ctx, fmt.Sprintf("DELETE FROM agent_group_members WHERE group_id = %s", placeholder1), groupID); err != nil {
		return err
	}
	if _, err := am.db.ExecContext(ctx, fmt.Sprintf("DELETE FROM agent_groups WHERE name = %s", placeholder1), name); err != nil {
		return err
	}

	for i, g := range am.groups {
		if g.Name == name {
			am.groups = append(am.groups[:i], am.groups[i+1:]...)
			break
		}
	}
	return nil
}

// RenameGroup 修改组名称
func (am *AgentManager) RenameGroup(oldName string, newName string) (*messages.AgentGroup, error) {
	am.mu.Lock()
	defer am.mu.Unlock()

	for _, g := range am.groups {
		if g.Name == newName {
			return nil, fmt.Errorf("组 %s 已存在", newName)
		}
	}

	ctx := context.Background()
	b := database.NewBuilder(am.db.GetDialect())
	query, args, err := b.Update("agent_groups").
		Set("name", newName).
		Set("updated_at", time.Now().UnixMilli()).
		Where(sq.Eq{"name": oldName}).
		ToSql()
	if err != nil {
		return nil, err
	}
	result, err := am.db.ExecContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return nil, fmt.Errorf("组不存在: %s", oldName)
	}

	for i, g := range am.groups {
		if g.Name == oldName {
			am.groups[i].Name = newName
			return &am.groups[i], nil
		}
	}
	return nil, fmt.Errorf("组不存在: %s", oldName)
}

// UpdateGroup 更新智能体组信息
func (am *AgentManager) UpdateGroup(name string, updates map[string]interface{}) (*messages.AgentGroup, error) {
	am.mu.Lock()
	defer am.mu.Unlock()

	ctx := context.Background()
	b := database.NewBuilder(am.db.GetDialect())
	upd := b.Update("agent_groups").Set("updated_at", time.Now().UnixMilli())

	for i, g := range am.groups {
		if g.Name == name {
			if newName, ok := updates["name"].(string); ok && newName != name {
				for _, g2 := range am.groups {
					if g2.Name == newName {
						return nil, fmt.Errorf("组 %s 已存在", newName)
					}
				}
				upd = upd.Set("name", newName)
				am.groups[i].Name = newName
			}
			if describe, ok := updates["describe"].(string); ok {
				upd = upd.Set("description", describe)
				am.groups[i].Describe = describe
			}
			if entryAgent, ok := updates["entryAgent"].(string); ok {
				upd = upd.Set("entry_agent", entryAgent)
				am.groups[i].EntryAgent = entryAgent
			}

			query, args, err := upd.Where(sq.Eq{"name": name}).ToSql()
			if err != nil {
				return nil, err
			}
			if _, err := am.db.ExecContext(ctx, query, args...); err != nil {
				return nil, err
			}
			return &am.groups[i], nil
		}
	}
	return nil, fmt.Errorf("组不存在: %s", name)
}

// AddMemberToGroup 添加成员到组
func (am *AgentManager) AddMemberToGroup(groupName string, agentName string) (*messages.AgentGroup, error) {
	am.mu.Lock()
	defer am.mu.Unlock()

	for i, g := range am.groups {
		if g.Name == groupName {
			agentFound := false
			for _, a := range am.agents {
				if a.Name == agentName {
					agentFound = true
					break
				}
			}
			if !agentFound {
				return nil, fmt.Errorf("智能体不存在: %s", agentName)
			}
			for _, m := range g.Members {
				if m == agentName {
					return nil, fmt.Errorf("智能体 %s 已在组 %s 中", agentName, groupName)
				}
			}

			ctx := context.Background()
			var groupID int64
			dialect := am.db.GetDialect()
			placeholder1 := dialect.Placeholder(1)
			if err := am.db.GetContext(ctx, &groupID, fmt.Sprintf("SELECT id FROM agent_groups WHERE name = %s", placeholder1), groupName); err != nil {
				return nil, err
			}
			insertQuery := dialect.InsertOrIgnore("agent_group_members", []string{"group_id", "agent_name"})
			if _, err := am.db.ExecContext(ctx, insertQuery, groupID, agentName); err != nil {
				return nil, err
			}

			am.groups[i].Members = append(am.groups[i].Members, agentName)
			return &am.groups[i], nil
		}
	}
	return nil, fmt.Errorf("组不存在: %s", groupName)
}

// RemoveMemberFromGroup 从组中移除成员
func (am *AgentManager) RemoveMemberFromGroup(groupName string, agentName string) (*messages.AgentGroup, error) {
	am.mu.Lock()
	defer am.mu.Unlock()

	for i, g := range am.groups {
		if g.Name == groupName {
			for j, m := range g.Members {
				if m == agentName {
					ctx := context.Background()
					dialect := am.db.GetDialect()
					placeholder1 := dialect.Placeholder(1)
					placeholder2 := dialect.Placeholder(2)

					var groupID int64
					if err := am.db.GetContext(ctx, &groupID, fmt.Sprintf("SELECT id FROM agent_groups WHERE name = %s", placeholder1), groupName); err != nil {
						return nil, err
					}
					if _, err := am.db.ExecContext(ctx, fmt.Sprintf("DELETE FROM agent_group_members WHERE group_id = %s AND agent_name = %s", placeholder1, placeholder2), groupID, agentName); err != nil {
						return nil, err
					}
					am.groups[i].Members = append(g.Members[:j], g.Members[j+1:]...)
					return &am.groups[i], nil
				}
			}
			return nil, fmt.Errorf("智能体 %s 不在组 %s 中", agentName, groupName)
		}
	}
	return nil, fmt.Errorf("组不存在: %s", groupName)
}

// GetGroupMembers 获取指定组的所有成员
func (am *AgentManager) GetGroupMembers(groupName string) ([]string, error) {
	for _, g := range am.groups {
		if g.Name == groupName {
			result := make([]string, len(g.Members))
			copy(result, g.Members)
			return result, nil
		}
	}
	return nil, fmt.Errorf("组不存在: %s", groupName)
}

// AddByDir 从目录添加智能体（读取文件后存入数据库）
func (am *AgentManager) AddByDir(dir string) error {
	am.mu.Lock()
	defer am.mu.Unlock()

	agentName := filepath.Base(dir)
	for _, a := range am.agents {
		if a.Name == agentName {
			return fmt.Errorf("智能体 %s 已存在", agentName)
		}
	}

	agent, err := LoadAgent(dir)
	if err != nil {
		return err
	}

	ctx := context.Background()
	agentID, err := am.dbCreateAgent(ctx, agent)
	if err != nil {
		return err
	}
	if err := am.dbSetRelations(ctx, agentID, agent); err != nil {
		return err
	}

	am.agents = append(am.agents, agent)
	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("[AgentManager] 智能体已从目录添加: %s", agentName))
	}
	return nil
}

// GetRunAgentName 获取运行智能体的名称
func (am *AgentManager) GetRunAgentName(runAgentInfo interfaces.RunAgentInfo) string {
	if runAgentInfo.Type == interfaces.RunAgentTypeAgent {
		return runAgentInfo.Name
	}
	group := am.GetGroup(runAgentInfo.Name)
	if group == nil {
		return ""
	}
	return group.EntryAgent
}

// ---------------------------------------------------------------------------
// 数据库辅助方法
// ---------------------------------------------------------------------------

func (am *AgentManager) dbGetAgentID(ctx context.Context, name string) (int64, error) {
	var id int64
	dialect := am.db.GetDialect()
	placeholder1 := dialect.Placeholder(1)
	if err := am.db.GetContext(ctx, &id, fmt.Sprintf("SELECT id FROM agents WHERE name = %s", placeholder1), name); err != nil {
		return 0, err
	}
	return id, nil
}

func (am *AgentManager) dbCreateAgent(ctx context.Context, agent messages.Agent) (int64, error) {
	b := database.NewBuilder(am.db.GetDialect())
	now := time.Now().UnixMilli()

	var desc, sysPrompt *string
	if agent.Describe != "" {
		desc = &agent.Describe
	}
	if agent.SystemPrompt != "" {
		sysPrompt = &agent.SystemPrompt
	}

	insertBuilder := b.Insert("agents").
		Columns("name", "description", "system_prompt", "temperature",
			"allow_all_agents", "allow_all_tools", "allow_all_skills",
			"is_enable_load_agent_doc", "is_enabled", "is_fake", "created_at", "updated_at").
		Values(agent.Name, desc, sysPrompt, agent.Temperature,
			agent.AllowAllAgents, agent.AllowAllTools, agent.AllowAllSkills,
			agent.IsEnableLoadAgentDoc, agent.IsEnabled, agent.IsFake, now, now)

	// PostgreSQL 需要使用 RETURNING 子句获取插入的 ID
	if am.db.GetDialect().SupportsReturning() {
		query, args, err := insertBuilder.Suffix("RETURNING id").ToSql()
		if err != nil {
			return 0, err
		}
		var id int64
		if err := am.db.GetContext(ctx, &id, query, args...); err != nil {
			return 0, err
		}
		return id, nil
	}

	query, args, err := insertBuilder.ToSql()
	if err != nil {
		return 0, err
	}
	result, err := am.db.ExecContext(ctx, query, args...)
	if err != nil {
		return 0, err
	}
	return result.LastInsertId()
}

func (am *AgentManager) dbUpdateAgent(ctx context.Context, agent messages.Agent) error {
	b := database.NewBuilder(am.db.GetDialect())

	var desc, sysPrompt *string
	if agent.Describe != "" {
		desc = &agent.Describe
	}
	if agent.SystemPrompt != "" {
		sysPrompt = &agent.SystemPrompt
	}

	query, args, err := b.Update("agents").
		Set("description", desc).
		Set("system_prompt", sysPrompt).
		Set("temperature", agent.Temperature).
		Set("allow_all_agents", agent.AllowAllAgents).
		Set("allow_all_tools", agent.AllowAllTools).
		Set("allow_all_skills", agent.AllowAllSkills).
		Set("is_enable_load_agent_doc", agent.IsEnableLoadAgentDoc).
		Set("is_enabled", agent.IsEnabled).
		Set("is_fake", agent.IsFake).
		Set("updated_at", time.Now().UnixMilli()).
		Where(sq.Eq{"name": agent.Name}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = am.db.ExecContext(ctx, query, args...)
	return err
}

func (am *AgentManager) dbDeleteAgent(ctx context.Context, name string) error {
	agentID, err := am.dbGetAgentID(ctx, name)
	if err != nil {
		return fmt.Errorf("智能体不存在: %s", name)
	}

	tx, err := am.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() {
		if err != nil {
			_ = tx.Rollback()
		}
	}()

	dialect := am.db.GetDialect()
	placeholder1 := dialect.Placeholder(1)

	for _, table := range []string{"agent_tools", "agent_skills", "agent_models", "agent_sub_agents", "agent_knowledge"} {
		deleteQuery := fmt.Sprintf("DELETE FROM %s WHERE agent_id = %s", dialect.Quote(table), placeholder1)
		if _, err = tx.ExecContext(ctx, deleteQuery, agentID); err != nil {
			return err
		}
	}
	deleteQuery := fmt.Sprintf("DELETE FROM agents WHERE name = %s", placeholder1)
	_, err = tx.ExecContext(ctx, deleteQuery, name)
	if err != nil {
		return err
	}
	return tx.Commit()
}

func (am *AgentManager) dbSetRelations(ctx context.Context, agentID int64, agent messages.Agent) error {
	tx, err := am.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() {
		if err != nil {
			_ = tx.Rollback()
		}
	}()

	type relation struct {
		table   string
		nameCol string
		values  []string
	}

	relations := []relation{
		{"agent_tools", "tool_name", agent.Tools},
		{"agent_skills", "skill_name", agent.Skills},
		{"agent_models", "model_id", agent.Models},
		{"agent_sub_agents", "sub_agent_name", agent.SubAgents},
		{"agent_knowledge", "knowledge_id", agent.KnowledgeIds},
	}

	dialect := am.db.GetDialect()
	placeholder1 := dialect.Placeholder(1)

	for _, rel := range relations {
		// 使用方言生成正确的 DELETE 语句
		deleteQuery := fmt.Sprintf("DELETE FROM %s WHERE agent_id = %s", dialect.Quote(rel.table), placeholder1)
		if _, err = tx.ExecContext(ctx, deleteQuery, agentID); err != nil {
			return err
		}
		// 使用方言生成正确的 INSERT OR IGNORE 语句
		insertQuery := dialect.InsertOrIgnore(rel.table, []string{"agent_id", rel.nameCol})
		for _, name := range rel.values {
			if _, err = tx.ExecContext(ctx, insertQuery, agentID, name); err != nil {
				return err
			}
		}
	}

	return tx.Commit()
}

func (am *AgentManager) dbGetStringList(ctx context.Context, table, agentIDCol, nameCol string, agentID int64) ([]string, error) {
	var names []string
	dialect := am.db.GetDialect()
	placeholder1 := dialect.Placeholder(1)
	query := fmt.Sprintf("SELECT %s FROM %s WHERE %s = %s", dialect.Quote(nameCol), dialect.Quote(table), dialect.Quote(agentIDCol), placeholder1)
	if err := am.db.SelectContext(ctx, &names, query, agentID); err != nil {
		return nil, err
	}
	return names, nil
}

// ---------------------------------------------------------------------------
// 数据转换
// ---------------------------------------------------------------------------

func agentRowToMessage(row *agentRow) messages.Agent {
	agent := messages.Agent{
		IsEnabled:            row.IsEnabled,
		IsFake:               row.IsFake,
		Name:                 row.Name,
		Temperature:          row.Temperature,
		AllowAllAgents:       row.AllowAllAgents,
		AllowAllTools:        row.AllowAllTools,
		AllowAllSkills:       row.AllowAllSkills,
		IsEnableLoadAgentDoc: row.IsEnableLoadAgentDoc,
		Tools:                []string{},
		Skills:               []string{},
		Models:               []string{},
		SubAgents:            []string{},
		KnowledgeIds:         []string{},
	}
	if row.Description != nil {
		agent.Describe = *row.Description
	}
	if row.SystemPrompt != nil {
		agent.SystemPrompt = *row.SystemPrompt
	}
	return agent
}

func agentGroupRowToMessage(row *agentGroupRow) messages.AgentGroup {
	group := messages.AgentGroup{
		Name:       row.Name,
		EntryAgent: row.EntryAgent,
		Members:    []string{},
	}
	if row.Description != nil {
		group.Describe = *row.Description
	}
	return group
}

// copyDirectory 递归复制目录（AddByDir 使用）
func copyDirectory(src, dest string) error {
	if err := os.MkdirAll(dest, 0755); err != nil {
		return err
	}
	entries, err := os.ReadDir(src)
	if err != nil {
		return err
	}
	for _, entry := range entries {
		srcPath := filepath.Join(src, entry.Name())
		destPath := filepath.Join(dest, entry.Name())
		if entry.IsDir() {
			if err := copyDirectory(srcPath, destPath); err != nil {
				return err
			}
		} else {
			data, err := os.ReadFile(srcPath)
			if err != nil {
				return err
			}
			if err := os.WriteFile(destPath, data, 0644); err != nil {
				return err
			}
		}
	}
	return nil
}

// 确保 sqlx 包被引用（通过参数类型检查）
var _ *sqlx.Tx = nil
