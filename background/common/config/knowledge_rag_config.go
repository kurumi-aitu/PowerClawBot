package config

// EmbeddingMode 嵌入向量提供商类型
type EmbeddingMode string

const (
	EmbeddingModeOpenAI      EmbeddingMode = "openai"
	EmbeddingModeLocal       EmbeddingMode = "local"
	EmbeddingModeModelScope  EmbeddingMode = "modelscope"
	EmbeddingModeHuggingFace EmbeddingMode = "huggingface"
)

type PowerClawRagServer struct {
	// RagServerUrl RAG 服务器 URL
	RagServerUrl string `json:"ragServerUrl"`

	// AdminApiKey 管理员 API 密钥
	AdminApiKey string `json:"adminApiKey"`

	// AdminUsername 管理员用户名
	AdminUsername string `json:"adminUsername"`

	// AdminPassword 管理员密码
	AdminPassword string `json:"adminPassword"`

	// AdminToken 管理员令牌
	AdminToken string `json:"adminToken"`
}

// KnowledgeRagConfig 知识库 RAG 检索配置
type KnowledgeRagConfig struct {
	// EmbeddingMode 嵌入向量提供商
	EmbeddingMode EmbeddingMode `json:"embeddingMode"`

	// PowerClawRagServer PowerClaw RAG 服务器配置
	PowerClawRagServer PowerClawRagServer `json:"powerClawRagServer"`
}
