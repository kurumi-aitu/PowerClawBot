package interfaces

import "power-claw-bot/common/messages"

// CompactResult 上下文压缩结果（类型别名，实际定义在 messages 包）
type CompactResult = messages.CompactResult

// UserPreference 用户偏好（类型别名，实际定义在 messages 包）
type UserPreference = messages.UserPreference

// IAgentMemorySystem 智能体记忆系统接口
type IAgentMemorySystem interface {
	// Rememory 回忆相关的内容，提取相关记忆并且返回
	Rememory(userMessage string, context IAgentBuildMessageContext) (*string, error)

	// ArchiveMemory 归档上下文为记忆
	ArchiveMemory(context IAgentBuildMessageContext) error

	// SaveFactMemory 保存长期记忆
	SaveFactMemory(name string, describe string, fact string, context IAgentBuildMessageContext) error

	// SaveUserPreference 保存用户偏好
	SaveUserPreference(username string, preference UserPreference, context IAgentBuildMessageContext) error

	// GetUserPreference 获取用户偏好
	GetUserPreference(username string) (*string, error)
}
