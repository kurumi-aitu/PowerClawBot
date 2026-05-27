package interfaces

import (
	"power-claw-bot/common/mate"
)

// IKnowledgeManager 知识库管理器接口
type IKnowledgeManager interface {
	// AddKnowledge 添加知识库
	AddKnowledge(knowledge mate.IKnowledgeMate) (*mate.IKnowledgeMate, error)

	// ListKnowledge 列出知识库
	ListKnowledge() ([]mate.IKnowledgeMate, error)

	// DeleteKnowledge 删除知识库
	DeleteKnowledge(knowledgeId string) error

	// UpdateKnowledge 更新知识库
	UpdateKnowledge(knowledge mate.IKnowledgeMate) (*mate.IKnowledgeMate, error)

	// GetKnowledge 获取知识库
	GetKnowledge(knowledgeId string) (*mate.IKnowledgeMate, error)

	// GetKnowledges 获取知识库列表
	GetKnowledges(knowledgeIds []string) ([]mate.IKnowledgeMate, error)

	// QueryKnowledges 查询知识库
	QueryKnowledges(query string, knowledgeIds []string) ([]mate.IKnowledgeMateSlice, error)

	// GetKnowledgeGroup 获取知识库组
	GetKnowledgeGroup(groupId string) (mate.IKnowledgeGroup, error)

	// ListKnowledgeGroups 列出知识库组
	ListKnowledgeGroups() ([]mate.IKnowledgeGroup, error)

	// CreateKnowledgeGroup 创建知识库组
	CreateKnowledgeGroup(group mate.IKnowledgeGroup) error

	// DeleteKnowledgeGroup 删除知识库组
	DeleteKnowledgeGroup(groupId string) error

	// UpdateKnowledgeGroup 更新知识库组
	UpdateKnowledgeGroup(group mate.IKnowledgeGroup) error
}
