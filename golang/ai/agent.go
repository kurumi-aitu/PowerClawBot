package ai

import (
	"encoding/json"
	"os"
	"path/filepath"
	"power-claw-bot/common/messages"
)

// AgentConfig agent.json 配置文件结构
type AgentConfig struct {
	Describe       string   `json:"describe"`
	Models         []string `json:"models,omitempty"`
	Temperature    *float64 `json:"temperature,omitempty"`
	Tools          []string `json:"tools,omitempty"`
	Skills         []string `json:"skills,omitempty"`
	SubAgents      []string `json:"subAgents,omitempty"`
	Icon           string   `json:"icon,omitempty"`
	AllowAllAgents *bool    `json:"allowAllAgents,omitempty"`
	AllowAllTools  *bool    `json:"allowAllTools,omitempty"`
	AllowAllSkills *bool    `json:"allowAllSkills,omitempty"`
	KnowledgeIds   []string `json:"knowledgeIds,omitempty"`
}

// LoadAgent 从目录加载智能体
func LoadAgent(agentDir string) (messages.Agent, error) {
	agent := messages.Agent{
		Name:      filepath.Base(agentDir),
		IsEnabled: boolPtr(true),
	}

	// 读取 agent.json 配置文件
	agentJsonPath := filepath.Join(agentDir, "agent.json")
	data, err := os.ReadFile(agentJsonPath)
	if err != nil {
		return agent, err
	}

	var agentConfig AgentConfig
	if err := json.Unmarshal(data, &agentConfig); err != nil {
		return agent, err
	}

	agent.Describe = agentConfig.Describe
	agent.Icon = agentConfig.Icon

	// 读取 role.md 文件作为系统提示
	roleMdPath := filepath.Join(agentDir, "role.md")
	roleContent, err := os.ReadFile(roleMdPath)
	if err == nil {
		agent.SystemPrompt = string(roleContent)
	}

	// 加载模型配置
	if len(agentConfig.Models) > 0 {
		agent.Models = agentConfig.Models
	}

	// 加载温度配置
	if agentConfig.Temperature != nil {
		agent.Temperature = agentConfig.Temperature
	}

	// 加载工具
	if len(agentConfig.Tools) > 0 {
		agent.Tools = agentConfig.Tools
	}

	// 加载技能
	if len(agentConfig.Skills) > 0 {
		agent.Skills = agentConfig.Skills
	}

	// 加载子代理
	if len(agentConfig.SubAgents) > 0 {
		agent.SubAgents = agentConfig.SubAgents
	}

	// 加载 allowAll 字段，设置默认值
	if agentConfig.AllowAllAgents != nil {
		agent.AllowAllAgents = agentConfig.AllowAllAgents
	} else {
		agent.AllowAllAgents = boolPtr(false)
	}
	if agentConfig.AllowAllTools != nil {
		agent.AllowAllTools = agentConfig.AllowAllTools
	} else {
		agent.AllowAllTools = boolPtr(true)
	}
	if agentConfig.AllowAllSkills != nil {
		agent.AllowAllSkills = agentConfig.AllowAllSkills
	} else {
		agent.AllowAllSkills = boolPtr(true)
	}

	// 加载知识库配置
	if len(agentConfig.KnowledgeIds) > 0 {
		agent.KnowledgeIds = agentConfig.KnowledgeIds
	}

	return agent, nil
}

// SaveAgentConfig 保存智能体配置到文件
func SaveAgentConfig(agentDir string, agent messages.Agent) error {
	agentConfig := AgentConfig{
		Describe:       agent.Describe,
		Models:         agent.Models,
		Temperature:    agent.Temperature,
		Tools:          agent.Tools,
		Skills:         agent.Skills,
		SubAgents:      agent.SubAgents,
		Icon:           agent.Icon,
		AllowAllAgents: agent.AllowAllAgents,
		AllowAllTools:  agent.AllowAllTools,
		AllowAllSkills: agent.AllowAllSkills,
		KnowledgeIds:   agent.KnowledgeIds,
	}

	data, err := json.MarshalIndent(agentConfig, "", "  ")
	if err != nil {
		return err
	}

	agentJsonPath := filepath.Join(agentDir, "agent.json")
	if err := os.WriteFile(agentJsonPath, data, 0644); err != nil {
		return err
	}

	// 保存 role.md
	roleMdPath := filepath.Join(agentDir, "role.md")
	return os.WriteFile(roleMdPath, []byte(agent.SystemPrompt), 0644)
}

func boolPtr(b bool) *bool { return &b }
