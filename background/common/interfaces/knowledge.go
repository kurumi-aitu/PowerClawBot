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
	ID string `json:"id"`
	// Name 知识库组名称
	Name string `json:"name"`
	// Description 描述
	Description string `json:"description"`
	// Username 所属用户
	Username string `json:"username"`
	// WorkspaceId 工作空间 ID
	WorkspaceId string `json:"workspace_id"`
	// DocCount 文档数量
	DocCount int `json:"doc_count"`
	// CreatedAt 创建时间
	CreatedAt string `json:"created_at"`
	// UpdatedAt 更新时间
	UpdatedAt string `json:"updated_at"`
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
	// Query 查询知识库
	Query(query string, knowledgeIds []string, username string) (*KnowledgeQueryResult, error)
	// ListGroups 列出知识库组
	ListGroups(username string) (*ListKnowledgeGroupsResult, error)
}
