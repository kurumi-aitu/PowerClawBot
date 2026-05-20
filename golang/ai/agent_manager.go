package ai

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"sync"
)

// agentsConfig agents.json 配置文件结构
type agentsConfig struct {
	DisabledAgents []string              `json:"disabledAgents,omitempty"`
	Groups         []messages.AgentGroup `json:"groups,omitempty"`
}

// AgentManager 智能体管理器实现
type AgentManager struct {
	agents         []messages.Agent
	disabledAgents []string
	groups         []messages.AgentGroup
	config         interfaces.IPowerClawConfig
	logger         interfaces.ILogger
	mu             sync.Mutex
}

// NewAgentManager 创建智能体管理器
func NewAgentManager() *AgentManager {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()

	return &AgentManager{
		agents:         make([]messages.Agent, 0),
		disabledAgents: make([]string, 0),
		groups:         make([]messages.AgentGroup, 0),
		config:         config,
		logger:         logger,
	}
}

// GetAgents 获取已加载的智能体
func (am *AgentManager) GetAgents() []messages.Agent {
	return am.agents
}

// LoadAgentsToMemory 加载智能体到内存
func (am *AgentManager) LoadAgentsToMemory() error {
	agentsDir := filepath.Join(am.config.GetRootDir(), "agents")

	// 确保目录存在
	if _, err := os.Stat(agentsDir); os.IsNotExist(err) {
		if err := os.MkdirAll(agentsDir, 0755); err != nil {
			return err
		}
		if am.logger != nil {
			am.logger.Info(fmt.Sprintf("创建智能体目录: %s", agentsDir))
		}
	}

	// 读取智能体目录下的所有子目录
	entries, err := os.ReadDir(agentsDir)
	if err != nil {
		return err
	}

	// 加载每个智能体
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		agentPath := filepath.Join(agentsDir, entry.Name())
		agent, err := LoadAgent(agentPath)
		if err != nil {
			if am.logger != nil {
				am.logger.Error(fmt.Sprintf("加载智能体失败 %s", agentPath), err)
			}
			continue
		}
		am.agents = append(am.agents, agent)
	}

	// 读取 agents.json 配置文件
	agentsJsonPath := filepath.Join(agentsDir, "agents.json")
	am.loadAgentsConfig(agentsJsonPath)

	return nil
}

// loadAgentsConfig 加载 agents.json 配置
func (am *AgentManager) loadAgentsConfig(agentsJsonPath string) {
	// 检查文件是否存在
	if _, err := os.Stat(agentsJsonPath); os.IsNotExist(err) {
		// 创建空配置
		emptyConfig := agentsConfig{
			DisabledAgents: []string{},
			Groups:         []messages.AgentGroup{},
		}
		data, _ := json.MarshalIndent(emptyConfig, "", "  ")
		os.WriteFile(agentsJsonPath, data, 0644)
		if am.logger != nil {
			am.logger.Info(fmt.Sprintf("创建空配置文件: %s", agentsJsonPath))
		}
		am.disabledAgents = []string{}
		am.groups = []messages.AgentGroup{}
		return
	}

	data, err := os.ReadFile(agentsJsonPath)
	if err != nil {
		if am.logger != nil {
			am.logger.Info(fmt.Sprintf("无法读取 agents.json: %s", err))
		}
		am.disabledAgents = []string{}
		am.groups = []messages.AgentGroup{}
		return
	}

	var cfg agentsConfig
	if err := json.Unmarshal(data, &cfg); err != nil {
		if am.logger != nil {
			am.logger.Info(fmt.Sprintf("无法解析 agents.json: %s", err))
		}
		am.disabledAgents = []string{}
		am.groups = []messages.AgentGroup{}
		return
	}

	am.disabledAgents = cfg.DisabledAgents
	if am.disabledAgents == nil {
		am.disabledAgents = []string{}
	}

	// 设置智能体的 isEnabled 状态
	for _, disabledName := range am.disabledAgents {
		for i := range am.agents {
			if am.agents[i].Name == disabledName {
				am.agents[i].IsEnabled = boolPtr(false)
				if am.logger != nil {
					am.logger.Info(fmt.Sprintf("智能体 %s 已被禁用", disabledName))
				}
				break
			}
		}
	}

	am.groups = cfg.Groups
	if am.groups == nil {
		am.groups = []messages.AgentGroup{}
	}
	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("加载了 %d 个智能体组", len(am.groups)))
	}
}

// GetAgent 获取智能体
func (am *AgentManager) GetAgent(agentName string) *messages.Agent {
	for i := range am.agents {
		if am.agents[i].Name == agentName {
			return &am.agents[i]
		}
	}
	return nil
}

// GetEnabledAgents 获取所有启用的智能体
func (am *AgentManager) GetEnabledAgents() []messages.Agent {
	var result []messages.Agent
	for _, agent := range am.agents {
		if agent.IsEnabled == nil || *agent.IsEnabled {
			result = append(result, agent)
		}
	}
	return result
}

// CreateAgent 创建智能体
func (am *AgentManager) CreateAgent(agent messages.Agent) (*messages.Agent, error) {
	am.mu.Lock()
	defer am.mu.Unlock()

	// 检查是否已存在同名智能体
	for _, a := range am.agents {
		if a.Name == agent.Name {
			return nil, fmt.Errorf("智能体 %s 已存在", agent.Name)
		}
	}

	// 创建智能体目录
	agentDir := filepath.Join(am.config.GetRootDir(), "agents", agent.Name)
	if err := os.MkdirAll(agentDir, 0755); err != nil {
		return nil, err
	}

	// 保存配置
	if err := SaveAgentConfig(agentDir, agent); err != nil {
		return nil, err
	}

	// 添加到内存
	am.agents = append(am.agents, agent)
	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("智能体已创建: %s", agent.Name))
	}

	return &agent, nil
}

// DeleteAgent 删除智能体
func (am *AgentManager) DeleteAgent(agentName string) error {
	am.mu.Lock()
	defer am.mu.Unlock()

	// 从内存中删除
	for i, a := range am.agents {
		if a.Name == agentName {
			am.agents = append(am.agents[:i], am.agents[i+1:]...)
			break
		}
	}

	// 删除文件目录
	agentDir := filepath.Join(am.config.GetRootDir(), "agents", agentName)
	os.RemoveAll(agentDir)
	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("智能体已删除: %s", agentName))
	}

	return nil
}

// UpdateAgent 更新智能体
func (am *AgentManager) UpdateAgent(agent messages.Agent) error {
	am.mu.Lock()
	defer am.mu.Unlock()

	// 检查智能体是否存在
	found := false
	for i := range am.agents {
		if am.agents[i].Name == agent.Name {
			am.agents[i] = agent
			found = true
			break
		}
	}
	if !found {
		return fmt.Errorf("智能体不存在: %s", agent.Name)
	}

	// 更新文件
	agentDir := filepath.Join(am.config.GetRootDir(), "agents", agent.Name)
	if err := SaveAgentConfig(agentDir, agent); err != nil {
		return err
	}

	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("智能体已更新: %s", agent.Name))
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

// modifyState 修改智能体状态
func (am *AgentManager) modifyState(agentName string, isEnabled bool) error {
	am.mu.Lock()
	defer am.mu.Unlock()

	found := false
	for i := range am.agents {
		if am.agents[i].Name == agentName {
			am.agents[i].IsEnabled = boolPtr(isEnabled)
			found = true
			break
		}
	}
	if !found {
		return fmt.Errorf("智能体不存在: %s", agentName)
	}

	// 更新禁用列表
	if isEnabled {
		for i, name := range am.disabledAgents {
			if name == agentName {
				am.disabledAgents = append(am.disabledAgents[:i], am.disabledAgents[i+1:]...)
				break
			}
		}
	} else {
		has := false
		for _, name := range am.disabledAgents {
			if name == agentName {
				has = true
				break
			}
		}
		if !has {
			am.disabledAgents = append(am.disabledAgents, agentName)
		}
	}

	// 更新配置文件
	am.saveDisabledAgents()

	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("智能体 %s 已被%s", agentName, map[bool]string{true: "启用", false: "禁用"}[isEnabled]))
	}

	return nil
}

// saveDisabledAgents 保存禁用的智能体列表到配置文件
func (am *AgentManager) saveDisabledAgents() {
	agentsDir := filepath.Join(am.config.GetRootDir(), "agents")
	agentsJsonPath := filepath.Join(agentsDir, "agents.json")

	// 读取现有配置
	data, _ := os.ReadFile(agentsJsonPath)
	var cfg agentsConfig
	json.Unmarshal(data, &cfg)

	cfg.DisabledAgents = am.disabledAgents
	cfg.Groups = am.groups

	newData, _ := json.MarshalIndent(cfg, "", "  ")
	os.WriteFile(agentsJsonPath, newData, 0644)
}

// GetSubAgents 获取子代理
func (am *AgentManager) GetSubAgents(agent messages.Agent) []messages.Agent {
	var result []messages.Agent
	for _, subAgentName := range agent.SubAgents {
		subAgent := am.GetAgent(subAgentName)
		if subAgent == nil {
			am.logger.Error(fmt.Sprintf("获取子智能体 %s 时出错", subAgentName))
			continue
		}
		result = append(result, *subAgent)
	}

	return result
}

// GetGroups 获取所有智能体组
func (am *AgentManager) GetGroups() []messages.AgentGroup {
	result := make([]messages.AgentGroup, len(am.groups))
	copy(result, am.groups)
	return result
}

// GetGroup 获取指定智能体组
func (am *AgentManager) GetGroup(groupName string) *messages.AgentGroup {
	for _, g := range am.groups {
		if g.Name == groupName {
			return &g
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

	group := messages.AgentGroup{
		Name:       name,
		Members:    []string{},
		Describe:   describe,
		EntryAgent: entryAgent,
	}

	am.groups = append(am.groups, group)
	am.saveDisabledAgents()

	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("智能体组已创建: %s", name))
	}

	return &group, nil
}

// DeleteGroup 删除智能体组
func (am *AgentManager) DeleteGroup(name string) error {
	am.mu.Lock()
	defer am.mu.Unlock()

	for i, g := range am.groups {
		if g.Name == name {
			am.groups = append(am.groups[:i], am.groups[i+1:]...)
			am.saveDisabledAgents()
			if am.logger != nil {
				am.logger.Info(fmt.Sprintf("智能体组已删除: %s", name))
			}
			return nil
		}
	}

	return fmt.Errorf("组不存在: %s", name)
}

// RenameGroup 修改组名称
func (am *AgentManager) RenameGroup(oldName string, newName string) (*messages.AgentGroup, error) {
	am.mu.Lock()
	defer am.mu.Unlock()

	for i, g := range am.groups {
		if g.Name == oldName {
			if oldName != newName {
				for _, g2 := range am.groups {
					if g2.Name == newName {
						return nil, fmt.Errorf("组 %s 已存在", newName)
					}
				}
			}
			am.groups[i].Name = newName
			am.saveDisabledAgents()
			if am.logger != nil {
				am.logger.Info(fmt.Sprintf("智能体组已重命名: %s -> %s", oldName, newName))
			}
			return &am.groups[i], nil
		}
	}

	return nil, fmt.Errorf("组不存在: %s", oldName)
}

// UpdateGroup 更新智能体组信息
func (am *AgentManager) UpdateGroup(name string, updates map[string]interface{}) (*messages.AgentGroup, error) {
	am.mu.Lock()
	defer am.mu.Unlock()

	for i, g := range am.groups {
		if g.Name == name {
			if newName, ok := updates["name"].(string); ok && newName != name {
				for _, g2 := range am.groups {
					if g2.Name == newName {
						return nil, fmt.Errorf("组 %s 已存在", newName)
					}
				}
				am.groups[i].Name = newName
			}
			if describe, ok := updates["describe"].(string); ok {
				am.groups[i].Describe = describe
			}
			if entryAgent, ok := updates["entryAgent"].(string); ok {
				am.groups[i].EntryAgent = entryAgent
			}
			am.saveDisabledAgents()
			if am.logger != nil {
				am.logger.Info(fmt.Sprintf("智能体组已更新: %s", name))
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
			// 检查智能体是否存在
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

			// 检查是否已在组中
			for _, m := range g.Members {
				if m == agentName {
					return nil, fmt.Errorf("智能体 %s 已在组 %s 中", agentName, groupName)
				}
			}

			am.groups[i].Members = append(am.groups[i].Members, agentName)
			am.saveDisabledAgents()
			if am.logger != nil {
				am.logger.Info(fmt.Sprintf("智能体 %s 已添加到组 %s", agentName, groupName))
			}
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
					am.groups[i].Members = append(g.Members[:j], g.Members[j+1:]...)
					am.saveDisabledAgents()
					if am.logger != nil {
						am.logger.Info(fmt.Sprintf("智能体 %s 已从组 %s 中移除", agentName, groupName))
					}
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

// AddByDir 从目录添加智能体
func (am *AgentManager) AddByDir(dir string) error {
	am.mu.Lock()
	defer am.mu.Unlock()

	agentName := filepath.Base(dir)

	// 检查是否存在同名智能体
	for _, a := range am.agents {
		if a.Name == agentName {
			return fmt.Errorf("智能体 %s 已存在", agentName)
		}
	}

	// 目标目录
	agentsDir := filepath.Join(am.config.GetRootDir(), "agents")
	targetDir := filepath.Join(agentsDir, agentName)

	// 复制目录
	if err := copyDirectory(dir, targetDir); err != nil {
		return err
	}

	// 加载智能体到内存
	agent, err := LoadAgent(targetDir)
	if err != nil {
		return err
	}
	am.agents = append(am.agents, agent)

	if am.logger != nil {
		am.logger.Info(fmt.Sprintf("智能体已从目录添加: %s", agentName))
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

// copyDirectory 递归复制目录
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
