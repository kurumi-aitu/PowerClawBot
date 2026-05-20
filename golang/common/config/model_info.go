package config

// ModelAbility represents the capabilities a model supports.
type ModelAbility string

const (
	ModelAbilityText     ModelAbility = "text"
	ModelAbilityImage    ModelAbility = "image"
	ModelAbilityDocument ModelAbility = "document"
)

// ModelInfo describes an AI model configuration.
type ModelInfo struct {
	// ID is the unique model identifier.
	ID string `json:"id"`

	// CompanyName is the company that created the model.
	CompanyName string `json:"companyName"`

	// Vendor is the provider/vendor identifier.
	Vendor string `json:"vendor"`

	// ModelName is the human-readable model name.
	ModelName string `json:"modelName"`

	// Description explains what the model is good at.
	Description string `json:"description"`

	// BaseURL is the API base endpoint for the model.
	BaseURL string `json:"baseUrl"`

	// Supports lists the abilities this model has.
	Supports []ModelAbility `json:"supports"`

	// Reasoning indicates whether the model supports reasoning/thinking output.
	Reasoning bool `json:"reasoning"`

	// MaxContextTokenLength is the maximum context window size.
	MaxContextTokenLength int `json:"maxContextTokenLength"`
}
