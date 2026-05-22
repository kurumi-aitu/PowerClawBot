package config

// ToolCallConfig configures tool-call behaviour.
type ToolCallConfig struct {
	// EnablePersistResults controls whether tool results are persisted to disk.
	EnablePersistResults bool `json:"enablePersistResults"`

	// PersistResultSizeChars is the threshold (in chars) above which a result is persisted.
	PersistResultSizeChars int `json:"persistResultSizeChars"`
}

// DefaultToolCallConfig returns the default tool-call configuration.
func DefaultToolCallConfig() ToolCallConfig {
	return ToolCallConfig{
		EnablePersistResults:   false,
		PersistResultSizeChars: 200,
	}
}
