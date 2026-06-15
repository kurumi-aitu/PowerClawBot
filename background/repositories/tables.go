package repositories

// UserRow 用户表行（对应 users 表）
type UserRow struct {
	ID           string  `db:"id"`
	Username     string  `db:"username"`
	PasswordHash string  `db:"password_hash"`
	Role         string  `db:"role"`
	TenantID     *string `db:"tenant_id"`
	Agent        *string `db:"agent"`
	AgentType    *string `db:"agent_type"`
	IsEnabled    bool    `db:"is_enabled"`
	LastLoginAt  *int64  `db:"last_login_at"`
	CreatedAt    int64   `db:"created_at"`
	UpdatedAt    int64   `db:"updated_at"`
}

// UserTaskRow 用户任务表行（对应 user_tasks 表）
type UserTaskRow struct {
	ID             string  `db:"id"`
	UserID         string  `db:"user_id"`
	Name           string  `db:"name"`
	Description    *string `db:"description"`
	Type           string  `db:"type"`
	Content        *string `db:"content"`
	IsEnabled      bool    `db:"is_enabled"`
	RunAgentName   *string `db:"run_agent_name"`
	RunAgentType   *string `db:"run_agent_type"`
	CronExpression *string `db:"cron_expression"`
	IsOnce         bool    `db:"is_once"`
	LastRunAt      *int64  `db:"last_run_at"`
	CreatedAt      int64   `db:"created_at"`
	UpdatedAt      int64   `db:"updated_at"`
}

// AgentRow 智能体表行（对应 agents 表）
type AgentRow struct {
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

// AgentToolRow 智能体工具关联（对应 agent_tools 表）
type AgentToolRow struct {
	ID       int64  `db:"id"`
	AgentID  int64  `db:"agent_id"`
	ToolName string `db:"tool_name"`
}

// AgentSkillRow 智能体技能关联（对应 agent_skills 表）
type AgentSkillRow struct {
	ID        int64  `db:"id"`
	AgentID   int64  `db:"agent_id"`
	SkillName string `db:"skill_name"`
}

// AgentModelRow 智能体模型关联（对应 agent_models 表）
type AgentModelRow struct {
	ID      int64  `db:"id"`
	AgentID int64  `db:"agent_id"`
	ModelID string `db:"model_id"`
}

// AgentSubAgentRow 智能体子代理关联（对应 agent_sub_agents 表）
type AgentSubAgentRow struct {
	ID           int64  `db:"id"`
	AgentID      int64  `db:"agent_id"`
	SubAgentName string `db:"sub_agent_name"`
}

// AgentKnowledgeRow 智能体知识库关联（对应 agent_knowledge 表）
type AgentKnowledgeRow struct {
	ID          int64  `db:"id"`
	AgentID     int64  `db:"agent_id"`
	KnowledgeID string `db:"knowledge_id"`
}

// AgentGroupRow 智能体组（对应 agent_groups 表）
type AgentGroupRow struct {
	ID          int64   `db:"id"`
	Name        string  `db:"name"`
	Description *string `db:"description"`
	EntryAgent  string  `db:"entry_agent"`
	CreatedAt   int64   `db:"created_at"`
	UpdatedAt   int64   `db:"updated_at"`
}

// AgentGroupMemberRow 智能体组成员（对应 agent_group_members 表）
type AgentGroupMemberRow struct {
	ID        int64  `db:"id"`
	GroupID   int64  `db:"group_id"`
	AgentName string `db:"agent_name"`
}

// SkillRow 技能表行（对应 skills 表）
type SkillRow struct {
	ID            int64   `db:"id"`
	Name          string  `db:"name"`
	Description   *string `db:"description"`
	Prompt        *string `db:"prompt"`
	RootDir       *string `db:"root_dir"`
	SkillFileName *string `db:"skill_file_name"`
	IsGlobal      bool    `db:"is_global"`
	IsEnabled     bool    `db:"is_enabled"`
	CreatedAt     int64   `db:"created_at"`
	UpdatedAt     int64   `db:"updated_at"`
}

// ToolRow 工具表行（对应 tools 表）
type ToolRow struct {
	ID              int64   `db:"id"`
	Name            string  `db:"name"`
	Description     *string `db:"description"`
	Params          *string `db:"params"` // JSON
	ToolLibraryName *string `db:"tool_library_name"`
	IsEnabled       bool    `db:"is_enabled"`
	CreatedAt       int64   `db:"created_at"`
	UpdatedAt       int64   `db:"updated_at"`
}

// MCPServiceRow MCP 服务表行（对应 mcp_services 表）
type MCPServiceRow struct {
	ID            int64   `db:"id"`
	Name          string  `db:"name"`
	Description   *string `db:"description"`
	TransportType string  `db:"transport_type"`
	Command       *string `db:"command"`
	Args          *string `db:"args"` // JSON
	URL           *string `db:"url"`
	Headers       *string `db:"headers"` // JSON
	Env           *string `db:"env"`     // JSON
	Timeout       int     `db:"timeout"`
	Shell         bool    `db:"shell"`
	Dependency    *string `db:"dependency"`
	Version       *string `db:"version"`
	IsEnabled     bool    `db:"is_enabled"`
	CreatedAt     int64   `db:"created_at"`
	UpdatedAt     int64   `db:"updated_at"`
}

// EnvRow 环境变量表行（对应 envs 表）
type EnvRow struct {
	ID        string  `db:"id"`
	Key       string  `db:"key"`
	Value     string  `db:"value"`
	UserID    string  `db:"user_id"`
	CreatedAt int64   `db:"created_at"`
	UpdatedAt int64   `db:"updated_at"`
}
