package interfaces

// ITextEmbedding 文本嵌入接口
type ITextEmbedding interface {
	// Initialize 初始化文本嵌入服务
	Initialize() error

	// Embed 文本嵌入
	Embed(text string) ([]float64, error)

	// Embeds 文本嵌入多个文本
	Embeds(texts []string) ([][]float64, error)
}
