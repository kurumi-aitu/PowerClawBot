package config

// EmbeddingMode defines the embedding provider.
type EmbeddingMode string

const (
	EmbeddingModeOpenAI      EmbeddingMode = "openai"
	EmbeddingModeLocal       EmbeddingMode = "local"
	EmbeddingModeModelScope  EmbeddingMode = "modelscope"
	EmbeddingModeHuggingFace EmbeddingMode = "huggingface"
)

// KnowledgeRagConfig configures RAG (Retrieval-Augmented Generation) behaviour.
type KnowledgeRagConfig struct {
	// EmbeddingMode is the embedding provider to use.
	EmbeddingMode EmbeddingMode

	// ModelName is the name of the embedding model.
	ModelName string

	// OpenAIAPIKey is the API key when using OpenAI embeddings.
	OpenAIAPIKey string

	// TopK is the maximum number of results to return during retrieval.
	TopK int

	// ConfidenceThreshold is the minimum similarity score (0-1) for a result to be included.
	ConfidenceThreshold float64

	// ChunkSize is the character length of each document chunk.
	ChunkSize int

	// ChunkOverlap is the number of overlapping characters between chunks.
	ChunkOverlap int

	// UploadDir is the directory where uploaded documents are stored.
	UploadDir string

	// ExecutePath is the path to the executable or script entry point.
	ExecutePath string
}
