package config

// ImageStrategy controls how images are included in conversation history.
type ImageStrategy string

const (
	// ImageStrategyLatestOnly includes images only in the latest user message.
	ImageStrategyLatestOnly ImageStrategy = "latest-only"

	// ImageStrategyAll includes images in every message.
	ImageStrategyAll ImageStrategy = "all"

	// ImageStrategyRecentN keeps images only in the most recent N messages.
	ImageStrategyRecentN ImageStrategy = "recent-n"
)

// ChatSettings holds user-facing chat behaviour options.
type ChatSettings struct {
	// ShowThinking controls whether the thinking process is displayed.
	ShowThinking bool `json:"showThinking"`

	// ShowToolCallLog controls whether tool-call logs are shown.
	ShowToolCallLog bool `json:"showToolCallLog"`

	// ToolCallEventMaxChars truncates tool-call arguments/results longer than this.
	ToolCallEventMaxChars int `json:"toolCallEventMaxChars"`

	// DefaultMessageLimit is the number of historical messages loaded by default.
	DefaultMessageLimit int `json:"defaultMessageLimit"`

	// ImageStrategy decides how images are retained in context.
	ImageStrategy ImageStrategy `json:"imageStrategy"`

	// ImageRecentCount is used when ImageStrategy is ImageStrategyRecentN.
	ImageRecentCount int `json:"imageRecentCount"`

	// MemoryExtractCount is how many relevant memory fragments are extracted during rememory.
	MemoryExtractCount int `json:"memoryExtractCount"`

	// MemoryRefineEnabled runs an LLM filter on recalled memories.
	MemoryRefineEnabled bool `json:"memoryRefineEnabled"`

	// MemoryArchiveThreshold archives short-term memories when importance exceeds this value.
	MemoryArchiveThreshold float64 `json:"memoryArchiveThreshold"`

	// MemoryForgetThreshold forgets long-term memories when importance drops below this value.
	MemoryForgetThreshold float64 `json:"memoryForgetThreshold"`
}

// DefaultChatSettings returns the default chat settings.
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
