package config

// UseModelContext holds runtime information for a specific model instance.
type UseModelContext struct {
	// ID is the model identifier.
	ID string `json:"id"`

	// APIKeys contains the primary and fallback API keys.
	APIKeys []string `json:"apiKeys"`

	// Temperature controls output randomness.
	Temperature float64 `json:"temperature"`

	// TokenUsage tracks cumulative token consumption for this model.
	TokenUsage TokensUsage `json:"tokenUsage,omitempty"`

	// IsEnable determines whether this model is active.
	IsEnable bool `json:"isEnable"`
}
