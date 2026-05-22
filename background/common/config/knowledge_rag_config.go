package config

// EmbeddingMode 嵌入向量提供商类型
type EmbeddingMode string

const (
	EmbeddingModeOpenAI      EmbeddingMode = "openai"
	EmbeddingModeLocal       EmbeddingMode = "local"
	EmbeddingModeModelScope  EmbeddingMode = "modelscope"
	EmbeddingModeHuggingFace EmbeddingMode = "huggingface"
)

// KnowledgeRagConfig 知识库 RAG 检索配置
type KnowledgeRagConfig struct {
	// EmbeddingMode 嵌入向量提供商
	EmbeddingMode EmbeddingMode `json:"embeddingMode"`

	// ModelName 嵌入模型名称
	ModelName string `json:"modelName"`

	// OpenAIAPIKey 使用 OpenAI 嵌入时的 API 密钥
	OpenAIAPIKey string `json:"openaiApiKey"`

	// TopK 检索返回的最大结果数
	TopK int `json:"topK"`

	// ConfidenceThreshold 最低相似度阈值（0-1），低于此值的结果将被过滤
	ConfidenceThreshold float64 `json:"confidenceThreshold"`

	// ChunkSize 每个文档分块的字符长度
	ChunkSize int `json:"chunkSize"`

	// ChunkOverlap 分块之间的重叠字符数
	ChunkOverlap int `json:"chunkOverlap"`

	// UploadDir 上传文档的存储目录
	UploadDir string `json:"uploadDir"`

	// ExecutePath 可执行文件或脚本入口路径
	ExecutePath string `json:"executePath"`
}
