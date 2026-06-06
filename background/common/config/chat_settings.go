package config

// ImageStrategy 图片在对话历史中的保留策略
type ImageStrategy string

const (
	// ImageStrategyLatestOnly 仅在最新的用户消息中包含图片
	ImageStrategyLatestOnly ImageStrategy = "latest-only"

	// ImageStrategyAll 在所有消息中包含图片
	ImageStrategyAll ImageStrategy = "all"

	// ImageStrategyRecentN 仅在最近 N 条消息中包含图片
	ImageStrategyRecentN ImageStrategy = "recent-n"
)

// ChatSettings 聊天行为配置
type ChatSettings struct {
	// ShowThinking 是否显示推理/思考过程
	ShowThinking bool `json:"showThinking"`

	// ShowToolCallLog 是否显示工具调用日志
	ShowToolCallLog bool `json:"showToolCallLog"`

	// ToolCallEventMaxChars 工具调用参数/结果的截断字符数
	ToolCallEventMaxChars int `json:"toolCallEventMaxChars"`

	// DefaultMessageLimit 默认加载的历史消息数量
	DefaultMessageLimit int `json:"defaultMessageLimit"`

	// ImageStrategy 图片在上下文中的保留策略
	ImageStrategy ImageStrategy `json:"imageStrategy"`

	// ImageRecentCount 当策略为 recent-n 时保留的最近消息数
	ImageRecentCount int `json:"imageRecentCount"`

	// MemoryExtractCount 记忆回忆时提取的相关记忆片段数量
	MemoryExtractCount int `json:"memoryExtractCount"`

	// MemoryRefineEnabled 是否对回忆的记忆运行 LLM 过滤
	MemoryRefineEnabled bool `json:"memoryRefineEnabled"`

	// MemoryArchiveThreshold 短期记忆重要性超过此值时归档为长期记忆
	MemoryArchiveThreshold float64 `json:"memoryArchiveThreshold"`

	// MemoryForgetThreshold 长期记忆重要性低于此值时被遗忘
	MemoryForgetThreshold float64 `json:"memoryForgetThreshold"`
}

// DefaultChatSettings 返回默认的聊天配置
func DefaultChatSettings() ChatSettings {
	return ChatSettings{
		ShowThinking:           true,
		ShowToolCallLog:        true,
		ToolCallEventMaxChars:  200,
		DefaultMessageLimit:    50,
		ImageStrategy:          ImageStrategyLatestOnly,
		ImageRecentCount:       3,
		MemoryExtractCount:     5,
		MemoryRefineEnabled:    true,
		MemoryArchiveThreshold: 3.0,
		MemoryForgetThreshold:  0.1,
	}
}
