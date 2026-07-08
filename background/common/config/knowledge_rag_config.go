package config

// EmbeddingMode 嵌入向量提供商类型
type EmbeddingMode string

type PowerClawRagServer struct {
	// RagServerUrl RAG 服务器 URL
	RagServerUrl string `json:"ragServerUrl"`
}

// KnowledgeRagConfig 知识库 RAG 检索配置
type KnowledgeRagConfig struct {
	// PowerClawRagServer PowerClaw RAG 服务器配置
	PowerClawRagServer PowerClawRagServer `json:"powerClawRagServer"`
}
