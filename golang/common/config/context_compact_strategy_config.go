package config

// ContextCompactStrategy determines how the conversation history is compacted.
type ContextCompactStrategy string

const (
	// ContextCompactStrategySummarize replaces old messages with a summary.
	ContextCompactStrategySummarize ContextCompactStrategy = "summarize"

	// ContextCompactStrategyTruncate directly removes messages that exceed the threshold.
	ContextCompactStrategyTruncate ContextCompactStrategy = "truncate"

	// ContextCompactStrategySlidingWindow keeps only the most recent N messages.
	ContextCompactStrategySlidingWindow ContextCompactStrategy = "slidingWindow"
)

// ContextCompactStrategyConfig controls automatic context compaction.
type ContextCompactStrategyConfig struct {
	// Enabled turns automatic compaction on/off.
	Enabled bool

	// ThresholdTokens triggers compaction when total context tokens exceed this value.
	ThresholdTokens int

	// PercentageThreshold triggers compaction when context exceeds this ratio of max model length.
	PercentageThreshold float64

	// TargetTokens is the desired token count after compaction.
	TargetTokens int

	// TargetPercentage is the desired ratio of max model length after compaction.
	TargetPercentage float64

	// Strategy selects the compaction algorithm.
	Strategy ContextCompactStrategy

	// ReserveRecentMessages is how many of the latest messages to keep untouched.
	ReserveRecentMessages int

	// SummaryPrompt is a custom prompt used when generating summaries.
	SummaryPrompt string

	// MinMessagesToCompact is the minimum number of messages before compaction is allowed.
	MinMessagesToCompact int
}

// DefaultContextCompactStrategyConfig returns the default compaction settings.
func DefaultContextCompactStrategyConfig() ContextCompactStrategyConfig {
	return ContextCompactStrategyConfig{
		Enabled:               true,
		ThresholdTokens:       4096,
		PercentageThreshold:   0.8,
		TargetTokens:          4096,
		TargetPercentage:      0.4,
		Strategy:              ContextCompactStrategySummarize,
		ReserveRecentMessages: 4,
		SummaryPrompt:         "",
		MinMessagesToCompact:  2,
	}
}
