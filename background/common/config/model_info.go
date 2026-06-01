package config

// ModelAbility 模型支持的能力类型
type ModelAbility string

const (
	ModelAbilityText     ModelAbility = "text"
	ModelAbilityImage    ModelAbility = "image"
	ModelAbilityDocument ModelAbility = "document"
)

// ModelInfo 模型配置信息
type ModelInfo struct {
	// ID 模型唯一标识符
	ID string `json:"id"`

	// CompanyName 模型所属公司名称
	CompanyName string `json:"companyName"`

	// Vendor 供应商标识
	Vendor string `json:"vendor"`

	// ModelName 模型名称
	ModelName string `json:"modelName"`

	// Description 模型描述
	Description string `json:"description"`

	// BaseURL 模型 API 基础地址
	BaseURL string `json:"baseUrl"`

	// Supports 模型支持的能力列表
	Supports []ModelAbility `json:"supports"`

	// Reasoning 是否支持推理/思考输出
	Reasoning bool `json:"reasoning"`

	// MaxContextTokenLength 最大上下文窗口长度
	MaxContextTokenLength int `json:"maxContextTokenLength"`
}
