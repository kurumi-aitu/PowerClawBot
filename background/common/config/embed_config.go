package config

const (
	EmbeddingModeOpenAI      EmbeddingMode = "openai"
	EmbeddingModeLocal       EmbeddingMode = "local"
	EmbeddingModeModelScope  EmbeddingMode = "modelscope"
	EmbeddingModeHuggingFace EmbeddingMode = "huggingface"
)

type EmbedConfig struct {
	// EmbeddingMode 嵌入向量提供商
	EmbeddingMode EmbeddingMode `json:"embeddingMode"`

	// ModelName 嵌入模型名称
	ModelName string `json:"modelName"`

	// OpenAIAPIKey 使用 OpenAI 嵌入时的 API 密钥
	OpenAIAPIKey string `json:"openaiApiKey"`

	// ExecutePath 可执行文件或脚本入口路径
	ExecutePath string `json:"executePath"`
}

// DefaultEmbedConfig 默认嵌入配置
var DefaultEmbedConfig = EmbedConfig{
	EmbeddingMode: EmbeddingModeModelScope,
	ModelName:     "damo/nlp_corom_sentence-embedding_chinese-base",
	OpenAIAPIKey:  "",
	ExecutePath:   "",
}
