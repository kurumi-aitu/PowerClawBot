package interfaces

import "power-claw-bot/common/config"

type KnowledgeQueryResult struct {
	// Success 是否成功
	Success bool `json:"success"`
	// Content 查询结果
	Content string `json:"content"`
	// TokensUsage 使用的 token 数量
	TokensUsage config.TokensUsage `json:"tokensUsage"`
}

// KnowledgeGroup 知识库组信息
type KnowledgeGroup struct {
	// ID 知识库组 ID
	ID string `json:"group_id"`
	// Name 知识库组名称
	Name string `json:"group_name"`
	// Description 描述
	Description string `json:"description"`
	// Workspace 工作空间
	Workspace string `json:"workspace"`
	// DocCount 文档数量
	DocCount int `json:"doc_count"`
	// CreatedAt 创建时间
	CreatedAt string `json:"created_at"`
}

// ListKnowledgeGroupsResult 列出知识库组的结果
type ListKnowledgeGroupsResult struct {
	// Groups 知识库组列表
	Groups []KnowledgeGroup `json:"groups"`
	// Total 总数
	Total int `json:"total"`
}

// IKnowledgeManager 知识库管理器接口
type IKnowledgeManager interface {
	// Query 查询知识库（userToken 为当前用户的 JWT token）
	Query(query string, knowledgeIds []string, userToken string) (*KnowledgeQueryResult, error)
	// ListGroups 列出知识库组（userToken 为当前用户的 JWT token）
	ListGroups(userToken string) (*ListKnowledgeGroupsResult, error)
}
