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

// IKnowledgeManager 知识库管理器接口
type IKnowledgeManager interface {
	// query 查询知识库
	Query(query string, knowledgeIds []string, username string) (*KnowledgeQueryResult, error)
}
