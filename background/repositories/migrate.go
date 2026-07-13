package repositories

import (
	"context"
	"fmt"
	"power-claw-bot/common/database"
)

// MigrateAll 执行所有表的自动迁移（建表）
func MigrateAll(db database.IDatabase) error {
	ctx := context.Background()
	dialect := db.GetDialect()

	// 根据方言选择自增主键语法
	autoInc := "INTEGER PRIMARY KEY AUTOINCREMENT"
	if dialect.GetName() == "postgresql" {
		autoInc = "SERIAL PRIMARY KEY"
	}

	sqls := []string{
		// 用户表
		`CREATE TABLE IF NOT EXISTS users (
			id VARCHAR(36) PRIMARY KEY,
			username VARCHAR(64) UNIQUE NOT NULL,
			password_hash VARCHAR(128) NOT NULL,
			role VARCHAR(16) NOT NULL DEFAULT 'user',
			tenant_id VARCHAR(64),
			agent VARCHAR(128),
			agent_type VARCHAR(16) DEFAULT 'agent',
			is_enabled BOOLEAN DEFAULT TRUE,
			last_login_at BIGINT,
			created_at BIGINT NOT NULL,
			updated_at BIGINT NOT NULL
		)`,
		`CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)`,
		`CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)`,

		// 用户任务表
		`CREATE TABLE IF NOT EXISTS user_tasks (
			id VARCHAR(36) PRIMARY KEY,
			user_id VARCHAR(36) NOT NULL,
			name VARCHAR(128) NOT NULL,
			description TEXT,
			type VARCHAR(16) NOT NULL,
			content TEXT,
			is_enabled BOOLEAN DEFAULT TRUE,
			run_agent_name VARCHAR(128),
			run_agent_type VARCHAR(16) DEFAULT 'agent',
			cron_expression VARCHAR(64),
			is_once BOOLEAN DEFAULT FALSE,
			last_run_at BIGINT,
			created_at BIGINT NOT NULL,
			updated_at BIGINT NOT NULL
		)`,
		`CREATE INDEX IF NOT EXISTS idx_user_tasks_user_id ON user_tasks(user_id)`,

		// 智能体表
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS agents (
			id %s,
			name VARCHAR(128) UNIQUE NOT NULL,
			description TEXT,
			system_prompt TEXT,
			temperature REAL DEFAULT 0.7,
			allow_all_agents BOOLEAN DEFAULT FALSE,
			allow_all_tools BOOLEAN DEFAULT TRUE,
			allow_all_skills BOOLEAN DEFAULT TRUE,
			is_enable_load_agent_doc BOOLEAN DEFAULT FALSE,
			is_enabled BOOLEAN DEFAULT TRUE,
			is_fake BOOLEAN DEFAULT FALSE,
			created_at BIGINT NOT NULL,
			updated_at BIGINT NOT NULL
		)`, autoInc),

		// 智能体工具关联
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS agent_tools (
			id %s,
			agent_id INTEGER NOT NULL,
			tool_name VARCHAR(128) NOT NULL,
			UNIQUE(agent_id, tool_name)
		)`, autoInc),
		`CREATE INDEX IF NOT EXISTS idx_agent_tools_agent_id ON agent_tools(agent_id)`,

		// 智能体技能关联
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS agent_skills (
			id %s,
			agent_id INTEGER NOT NULL,
			skill_name VARCHAR(128) NOT NULL,
			UNIQUE(agent_id, skill_name)
		)`, autoInc),
		`CREATE INDEX IF NOT EXISTS idx_agent_skills_agent_id ON agent_skills(agent_id)`,

		// 智能体模型关联
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS agent_models (
			id %s,
			agent_id INTEGER NOT NULL,
			model_id VARCHAR(64) NOT NULL,
			UNIQUE(agent_id, model_id)
		)`, autoInc),
		`CREATE INDEX IF NOT EXISTS idx_agent_models_agent_id ON agent_models(agent_id)`,

		// 智能体子代理关联
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS agent_sub_agents (
			id %s,
			agent_id INTEGER NOT NULL,
			sub_agent_name VARCHAR(128) NOT NULL,
			UNIQUE(agent_id, sub_agent_name)
		)`, autoInc),
		`CREATE INDEX IF NOT EXISTS idx_agent_sub_agents_agent_id ON agent_sub_agents(agent_id)`,

		// 智能体知识库关联
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS agent_knowledge (
			id %s,
			agent_id INTEGER NOT NULL,
			knowledge_id VARCHAR(64) NOT NULL,
			UNIQUE(agent_id, knowledge_id)
		)`, autoInc),
		`CREATE INDEX IF NOT EXISTS idx_agent_knowledge_agent_id ON agent_knowledge(agent_id)`,

		// 智能体组表
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS agent_groups (
			id %s,
			name VARCHAR(128) UNIQUE NOT NULL,
			description TEXT,
			entry_agent VARCHAR(128) NOT NULL,
			created_at BIGINT NOT NULL,
			updated_at BIGINT NOT NULL
		)`, autoInc),

		// 智能体组成员
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS agent_group_members (
			id %s,
			group_id INTEGER NOT NULL,
			agent_name VARCHAR(128) NOT NULL,
			UNIQUE(group_id, agent_name)
		)`, autoInc),
		`CREATE INDEX IF NOT EXISTS idx_agent_group_members_group_id ON agent_group_members(group_id)`,

		// 技能表
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS skills (
			id %s,
			name VARCHAR(128) UNIQUE NOT NULL,
			description TEXT,
			prompt TEXT,
			root_dir VARCHAR(256),
			skill_file_name VARCHAR(128),
			is_global BOOLEAN DEFAULT FALSE,
			is_enabled BOOLEAN DEFAULT TRUE,
			created_at BIGINT NOT NULL,
			updated_at BIGINT NOT NULL
		)`, autoInc),

		// 工具表
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS tools (
			id %s,
			name VARCHAR(128) UNIQUE NOT NULL,
			description TEXT,
			params TEXT,
			tool_library_name VARCHAR(128),
			is_enabled BOOLEAN DEFAULT TRUE,
			created_at BIGINT NOT NULL,
			updated_at BIGINT NOT NULL
		)`, autoInc),

		// MCP 服务表
		`CREATE TABLE IF NOT EXISTS mcp_services (
			id VARCHAR(128) PRIMARY KEY,
			name VARCHAR(128) UNIQUE NOT NULL,
			description TEXT,
			transport_type VARCHAR(32) NOT NULL,
			command VARCHAR(256),
			args TEXT,
			url VARCHAR(512),
			env TEXT,
			timeout INTEGER DEFAULT 30,
			shell BOOLEAN DEFAULT FALSE,
			dependency VARCHAR(16),
			version VARCHAR(32),
			is_enabled BOOLEAN DEFAULT TRUE,
			created_at BIGINT NOT NULL,
			updated_at BIGINT NOT NULL
		)`,

		// 环境变量表
		`CREATE TABLE IF NOT EXISTS envs (
			id VARCHAR(36) PRIMARY KEY,
			key TEXT NOT NULL,
			value TEXT NOT NULL,
			user_id VARCHAR(36) NOT NULL,
			created_at BIGINT NOT NULL,
			updated_at BIGINT NOT NULL
		)`,
		`CREATE INDEX IF NOT EXISTS idx_envs_user_id ON envs(user_id)`,
		`CREATE UNIQUE INDEX IF NOT EXISTS idx_envs_user_key ON envs(user_id, key)`,

	}

	for _, sql := range sqls {
		if _, err := db.ExecContext(ctx, sql); err != nil {
			return fmt.Errorf("迁移失败 [%s]: %w", sql[:min(50, len(sql))], err)
		}
	}

	// 迁移：删除 mcp_services 旧的 headers 列
	// SQLite 不支持 IF EXISTS，列不存在时报错属正常情况，直接忽略
	db.ExecContext(ctx, `ALTER TABLE mcp_services DROP COLUMN headers`)

	return nil
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}
