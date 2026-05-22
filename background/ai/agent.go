package ai

import (
	"encoding/json"
	"os"
	"path/filepath"
	"power-claw-bot/common/messages"
)

// LoadAgent 从目录加载智能体
func LoadAgent(agentDir string) (messages.Agent, error) {
	var agentName string = filepath.Base(agentDir)

	// 读取 agent.json 配置文件
	agentJsonPath := filepath.Join(agentDir, "agent.json")
	data, err := os.ReadFile(agentJsonPath)
	if err != nil {
		return messages.Agent{
			Name: agentName,
		}, err
	}

	var agent messages.Agent
	if err := json.Unmarshal(data, &agent); err != nil {
		return agent, err
	}
	// 读取 role.md 文件作为系统提示
	roleMdPath := filepath.Join(agentDir, "role.md")
	roleContent, err := os.ReadFile(roleMdPath)
	if err != nil {
		return agent, err
	}
	// agent.Name = agentName
	agent.SystemPrompt = string(roleContent)

	return agent, nil
}

// SaveAgentConfig 保存智能体配置到文件
func SaveAgentConfig(agentDir string, agent messages.Agent) error {
	// 忽略 SystemPrompt 字段
	var systemPrompt string = agent.SystemPrompt
	agent.SystemPrompt = ""
	data, err := json.MarshalIndent(agent, "", "  ")
	if err != nil {
		return err
	}

	agentJsonPath := filepath.Join(agentDir, "agent.json")
	if err := os.WriteFile(agentJsonPath, data, 0644); err != nil {
		return err
	}

	// 保存 role.md 文件
	roleMdPath := filepath.Join(agentDir, "role.md")
	return os.WriteFile(roleMdPath, []byte(systemPrompt), 0644)
}

func boolPtr(b bool) *bool { return &b }
