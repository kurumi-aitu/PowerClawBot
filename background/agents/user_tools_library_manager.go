package agents

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"sync"
)

// UserToolsLibraryManager 用户工具库池管理器实现
type UserToolsLibraryManager struct {
	mu sync.RWMutex
	// userPools 用户工具库池：userId -> 已 fork 的工具库列表
	userPools       map[string][]interfaces.IToolsLibrary
	toolsManager    interfaces.IToolsManager
	agentManager    interfaces.IAgentManager
	userEnvsManager interfaces.IUserEnvsManager
	userManager     interfaces.IUserManager
}

// NewUserToolsLibraryManager 创建用户工具库池管理器
func NewUserToolsLibraryManager() *UserToolsLibraryManager {
	return &UserToolsLibraryManager{
		userPools:       make(map[string][]interfaces.IToolsLibrary),
		toolsManager:    serverids.GetToolsManager(),
		agentManager:    serverids.GetAgentManager(),
		userEnvsManager: serverids.GetUserEnvsManager(),
		userManager:     serverids.GetUserManager(),
	}
}

// buildForkEnvs 构建 fork 所用的环境变量：
// 先将用户字段以 UPPER_SNAKE_CASE 写入 map，再用用户自定义环境变量覆盖，允许用户值优先。
func (m *UserToolsLibraryManager) buildForkEnvs(userId string) map[string]string {
	envs := make(map[string]string)

	// 将用户结构体字段写入环境变量（UPPER_SNAKE_CASE）
	if m.userManager != nil {
		user, err := m.userManager.GetUserById(userId)
		if err == nil && user != nil {
			envs["USER_ID"] = user.Id
			envs["USER_NAME"] = user.Username
			envs["USER_ROLE"] = user.Role
			envs["USER_AGENT"] = user.Agent
			envs["USER_AGENT_TYPE"] = user.AgentType
			envs["USER_TENANT_ID"] = user.TenantId
		}
	}

	// 用用户自定义环境变量覆盖，用户配置优先
	userEnvs, err := m.userEnvsManager.GetEnvsByUserId(userId)
	if err == nil {
		for k, v := range userEnvs {
			envs[k] = v
		}
	}

	return envs
}

// findInPool 从用户池中查找指定 ID 的工具库（调用方持有读锁）
func (m *UserToolsLibraryManager) findInPool(userId string, libId string) interfaces.IToolsLibrary {
	for _, lib := range m.userPools[userId] {
		if lib.GetId() == libId {
			return lib
		}
	}
	return nil
}

// GetToolsForUser 获取指定用户在指定智能体下可用的工具列表
func (m *UserToolsLibraryManager) GetToolsForUser(userId string, agentName string) ([]interfaces.ITools, error) {
	agent := m.agentManager.GetAgent(agentName)
	if agent == nil {
		return nil, fmt.Errorf("智能体不存在: %s", agentName)
	}
	return m.GetToolsForUserByAgent(userId, agent)
}

// GetToolsForUser 获取指定用户在指定智能体下可用的工具列表
func (m *UserToolsLibraryManager) GetToolsForUserByAgent(userId string, agent *messages.Agent) ([]interfaces.ITools, error) {
	if agent == nil {
		return nil, fmt.Errorf("智能体不存在")
	}

	// 收集该智能体所需工具库（按库 ID 去重）
	allLibraries := m.toolsManager.GetToolLibrarys()
	neededLibIds := make(map[string]interfaces.IToolsLibrary)
	for _, toolName := range agent.Tools {
		for _, lib := range allLibraries {
			for _, t := range lib.GetTools() {
				if t.Name == toolName {
					neededLibIds[lib.GetId()] = lib
				}
			}
		}
	}

	// 确保每个所需工具库都有对应的用户 fork
	for libId, originalLib := range neededLibIds {
		m.mu.RLock()
		found := m.findInPool(userId, libId)
		m.mu.RUnlock()

		if found == nil {
			forked, err := originalLib.Fork(m.buildForkEnvs(userId))
			if err != nil {
				return nil, fmt.Errorf("fork 工具库失败 [%s]: %w", libId, err)
			}

			m.mu.Lock()
			// 双重检查，防止并发重复 fork
			if m.findInPool(userId, libId) == nil {
				m.userPools[userId] = append(m.userPools[userId], forked)
			}
			m.mu.Unlock()
		}
	}

	// 从用户池中取出对应工具库，组装工具列表
	m.mu.RLock()
	defer m.mu.RUnlock()

	var result []interfaces.ITools
	seen := make(map[string]bool)
	for libId := range neededLibIds {
		lib := m.findInPool(userId, libId)
		if lib == nil {
			continue
		}
		for _, t := range lib.GetTools() {
			if !seen[t.Name] {
				seen[t.Name] = true
				result = append(result, interfaces.ITools{
					Name:        t.Name,
					Describe:    t.Describe,
					Params:      t.Params,
					ToolLibrary: lib,
				})
			}
		}
	}
	return result, nil
}

// GetToolForUserByToolName 根据工具名获取指定用户的工具（含用户 fork 的工具库）
// 优先从用户池中查找，命中则直接返回；未命中则从全局工具库 fork 后加入用户池再返回。
func (m *UserToolsLibraryManager) GetToolForUserByToolName(userId string, toolName string) (interfaces.ITools, error) {
	// 优先从用户池中查找
	m.mu.RLock()
	for _, lib := range m.userPools[userId] {
		for _, t := range lib.GetTools() {
			if t.Name == toolName {
				tool := interfaces.ITools{
					Name:        t.Name,
					Describe:    t.Describe,
					Params:      t.Params,
					ToolLibrary: lib,
				}
				m.mu.RUnlock()
				return tool, nil
			}
		}
	}
	m.mu.RUnlock()

	// 用户池未命中，从全局工具库找到包含该工具的原始工具库
	var originalLib interfaces.IToolsLibrary
	for _, lib := range m.toolsManager.GetToolLibrarys() {
		for _, t := range lib.GetTools() {
			if t.Name == toolName {
				originalLib = lib
				break
			}
		}
		if originalLib != nil {
			break
		}
	}
	if originalLib == nil {
		return interfaces.ITools{}, fmt.Errorf("工具不存在: %s", toolName)
	}

	libId := originalLib.GetId()

	// fork 并写入用户池（双重检查）
	forked, err := originalLib.Fork(m.buildForkEnvs(userId))
	if err != nil {
		return interfaces.ITools{}, fmt.Errorf("fork 工具库失败 [%s]: %w", libId, err)
	}

	m.mu.Lock()
	if m.findInPool(userId, libId) == nil {
		m.userPools[userId] = append(m.userPools[userId], forked)
	}
	forkedLib := m.findInPool(userId, libId)
	m.mu.Unlock()

	// 从 forked 库中返回目标工具
	for _, t := range forkedLib.GetTools() {
		if t.Name == toolName {
			return interfaces.ITools{
				Name:        t.Name,
				Describe:    t.Describe,
				Params:      t.Params,
				ToolLibrary: forkedLib,
			}, nil
		}
	}
	return interfaces.ITools{}, fmt.Errorf("工具库 fork 后未找到工具: %s", toolName)
}

// GetUserPool 获取指定用户的整个工具库池
func (m *UserToolsLibraryManager) GetUserPool(userId string) []interfaces.IToolsLibrary {
	m.mu.RLock()
	defer m.mu.RUnlock()
	pool := m.userPools[userId]
	if pool == nil {
		return []interfaces.IToolsLibrary{}
	}
	result := make([]interfaces.IToolsLibrary, len(pool))
	copy(result, pool)
	return result
}

// ClearUserPool 清空指定用户的工具池
func (m *UserToolsLibraryManager) ClearUserPool(userId string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.userPools, userId)
}
