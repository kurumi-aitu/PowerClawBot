package interfaces

import "power-claw-bot/common/messages"

// IAgentManager 智能体管理器接口
type IAgentManager interface {
	// GetAgents 获取已加载的智能体
	GetAgents() []messages.Agent

	// LoadAgentsToMemory 加载智能体到内存
	LoadAgentsToMemory() error

	// GetAgent 加载智能体
	GetAgent(agentName string) *messages.Agent

	// CreateAgent 创建智能体
	CreateAgent(agent messages.Agent) (*messages.Agent, error)

	// DeleteAgent 删除智能体
	DeleteAgent(agentName string) error

	// UpdateAgent 更新智能体
	UpdateAgent(agent messages.Agent) error

	// GetEnabledAgents 获取所有启用的智能体
	GetEnabledAgents() []messages.Agent

	// DisableAgent 禁用智能体
	DisableAgent(agentName string) error

	// EnableAgent 启用智能体
	EnableAgent(agentName string) error

	// GetSubAgents 获取子代理
	GetSubAgents(agent messages.Agent) []messages.Agent

	// GetGroups 获取所有智能体组
	GetGroups() []messages.AgentGroup

	// GetGroup 获取指定智能体组
	GetGroup(groupName string) *messages.AgentGroup

	// CreateGroup 创建智能体组
	CreateGroup(name string, describe string, entryAgent string) (*messages.AgentGroup, error)

	// DeleteGroup 删除智能体组
	DeleteGroup(name string) error

	// RenameGroup 修改组名称
	RenameGroup(oldName string, newName string) (*messages.AgentGroup, error)

	// UpdateGroup 更新智能体组信息
	UpdateGroup(name string, updates map[string]interface{}) (*messages.AgentGroup, error)

	// AddMemberToGroup 添加成员到组
	AddMemberToGroup(groupName string, agentName string) (*messages.AgentGroup, error)

	// RemoveMemberFromGroup 从组中移除成员
	RemoveMemberFromGroup(groupName string, agentName string) (*messages.AgentGroup, error)

	// GetGroupMembers 获取指定组的所有成员
	GetGroupMembers(groupName string) ([]string, error)

	// AddByDir 从目录添加智能体
	AddByDir(dir string) error

	// GetRunAgentName 获取运行智能体的名称
	GetRunAgentName(runAgentInfo RunAgentInfo) string
}
