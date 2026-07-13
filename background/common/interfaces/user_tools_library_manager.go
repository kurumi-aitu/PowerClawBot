package interfaces

import "power-claw-bot/common/messages"

// IUserToolsLibraryManager 用户工具库池管理器接口
// 以用户ID为粒度维护内存中已 fork 的工具库，同一用户的所有会话共享同一工具池。
type IUserToolsLibraryManager interface {
	// GetToolsForUser 获取指定用户在指定智能体下可用的工具列表。
	// 若用户池中尚无某工具库的 fork，则自动从 IToolsManager 取得原始库，
	// 用用户环境变量 fork 后加入池，再返回。
	GetToolsForUser(userId string, agentName string) ([]ITools, error)

	// GetToolsForUserByAgent 获取指定用户在指定智能体下可用的工具列表。
	// 若用户池中尚无某工具库的 fork，则自动从 IToolsManager 取得原始库，
	// 用用户环境变量 fork 后加入池，再返回。
	GetToolsForUserByAgent(userId string, agent *messages.Agent) ([]ITools, error)
		
	// GetToolForUserByToolName 获取指定用户在指定智能体下可用的工具。
	// 若用户池中尚无该工具的 fork，则自动从 IToolsManager 取得原始库，
	// 用用户环境变量 fork 后加入池，再返回。
	GetToolForUserByToolName(userId string, toolName string) (ITools, error)

	// GetUserPool 获取指定用户的整个工具库池（调试/管理用）
	GetUserPool(userId string) []IToolsLibrary

	// ClearUserPool 清空指定用户的工具池（用户退出或需要重置时调用）
	ClearUserPool(userId string)
}
