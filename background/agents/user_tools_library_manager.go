package agents

import (
	"fmt"
	"sync"

	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
)

// UserToolsLibraryManager 用户工具库池管理器实现
type UserToolsLibraryManager struct {
	mu              sync.RWMutex
	// userPools 用户工具库池：userId -> 已 fork 的工具库列表
	userPools       map[string][]interfaces.IToolsLibrary
	toolsManager    interfaces.IToolsManager
	agentManager    interfaces.IAgentManager
	userEnvsManager interfaces.IUserEnvsManager
}

// NewUserToolsLibraryManager 创建用户工具库池管理器
func NewUserToolsLibraryManager() *UserToolsLibraryManager {
	return &UserToolsLibraryManager{
		userPools:       make(map[string][]interfaces.IToolsLibrary),
		toolsManager:    serverids.GetToolsManager(),
		agentManager:    serverids.GetAgentManager(),
		userEnvsManager: serverids.GetUserEnvsManager(),
	}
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
			// 获取用户环境变量并 fork
			envs, err := m.userEnvsManager.GetEnvsByUserId(userId)
			if err != nil {
				envs = map[string]string{}
			}
			forked := originalLib.Fork(envs)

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
