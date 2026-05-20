package config

import (
	"sync"
)

// Builtin model list (used to determine whether a model can be deleted).
var builtinModelInfos = []ModelInfo{
	// deepseek
	{
		ID: "deepseek-chat", CompanyName: "DeepSeek", Vendor: "deepseek", ModelName: "deepseek-chat",
		Description: "DeepSeek-V3 通用对话模型，擅长通用对话、文本生成、翻译、推理等任务",
		BaseURL: "https://api.deepseek.com", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage},
		Reasoning: false, MaxContextTokenLength: 128000,
	},
	{
		ID: "deepseek-reasoner", CompanyName: "DeepSeek", Vendor: "deepseek", ModelName: "deepseek-reasoner",
		Description: "DeepSeek-R1 推理模型，在数学、代码、逻辑推理等任务上表现优异",
		BaseURL: "https://api.deepseek.com", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage},
		Reasoning: true, MaxContextTokenLength: 128000,
	},
	{
		ID: "deepseek-v4-pro", CompanyName: "DeepSeek", Vendor: "deepseek", ModelName: "deepseek-v4-pro",
		Description: "DeepSeek-V4 Pro 模型，更加强大和专业的模型，在数学、代码、逻辑推理等任务上表现优异",
		BaseURL: "https://api.deepseek.com", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage},
		Reasoning: true, MaxContextTokenLength: 1280000,
	},
	// qwen
	{
		ID: "qwen-turbo", CompanyName: "阿里云", Vendor: "qwen", ModelName: "qwen-turbo",
		Description: "通义千问 Turbo 版本，平衡性能与成本，适合大多数场景",
		BaseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1", Supports: []ModelAbility{ModelAbilityText},
		Reasoning: false, MaxContextTokenLength: 128000,
	},
	{
		ID: "qwen-plus", CompanyName: "阿里云", Vendor: "qwen", ModelName: "qwen-plus",
		Description: "通义千问 Plus 版本，更强的理解和生成能力",
		BaseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage},
		Reasoning: false, MaxContextTokenLength: 128000,
	},
	{
		ID: "qwen-max", CompanyName: "阿里云", Vendor: "qwen", ModelName: "qwen-max",
		Description: "通义千问 Max 版本，最强性能，适合复杂任务",
		BaseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage, ModelAbilityDocument},
		Reasoning: false, MaxContextTokenLength: 32000,
	},
	{
		ID: "qwen-coder-plus", CompanyName: "阿里云", Vendor: "qwen", ModelName: "qwen-coder-plus",
		Description: "通义千问代码专用模型，擅长编程、代码补全、代码解释等",
		BaseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1", Supports: []ModelAbility{ModelAbilityText},
		Reasoning: false, MaxContextTokenLength: 128000,
	},
	// kimi
	{
		ID: "kimi-k2.5", CompanyName: "月之暗面", Vendor: "kimi", ModelName: "kimi-k2.5",
		Description: "Kimi K2.5 多模态模型，支持超长上下文（最高 256K），擅长长文档处理和多模态理解",
		BaseURL: "https://api.moonshot.cn/v1", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage, ModelAbilityDocument},
		Reasoning: false, MaxContextTokenLength: 256000,
	},
	{
		ID: "kimi-latest", CompanyName: "月之暗面", Vendor: "kimi", ModelName: "kimi-latest",
		Description: "Kimi 最新版本模型，始终指向最新发布的稳定版本",
		BaseURL: "https://api.moonshot.cn/v1", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage, ModelAbilityDocument},
		Reasoning: false, MaxContextTokenLength: 256000,
	},
}

var (
	staticModelInfos = make([]ModelInfo, len(builtinModelInfos))
	staticModelMu    sync.RWMutex
)

func init() {
	copy(staticModelInfos, builtinModelInfos)
}

// IsBuiltinModel reports whether a model ID belongs to the built-in list.
func IsBuiltinModel(modelId string) bool {
	for _, m := range builtinModelInfos {
		if m.ID == modelId {
			return true
		}
	}
	return false
}

// GetBuiltinModelInfos returns a copy of the built-in model list.
func GetBuiltinModelInfos() []ModelInfo {
	result := make([]ModelInfo, len(builtinModelInfos))
	copy(result, builtinModelInfos)
	return result
}

// AddCustomModel registers a user-defined model if the ID does not already exist.
func AddCustomModel(model ModelInfo) {
	staticModelMu.Lock()
	defer staticModelMu.Unlock()
	for _, m := range staticModelInfos {
		if m.ID == model.ID {
			return
		}
	}
	staticModelInfos = append(staticModelInfos, model)
}

// RemoveCustomModel removes a user-defined model. Built-in models cannot be removed.
func RemoveCustomModel(modelId string) bool {
	if IsBuiltinModel(modelId) {
		return false
	}
	staticModelMu.Lock()
	defer staticModelMu.Unlock()
	for i, m := range staticModelInfos {
		if m.ID == modelId {
			staticModelInfos = append(staticModelInfos[:i], staticModelInfos[i+1:]...)
			return true
		}
	}
	return false
}

// UpdateModelInfo updates fields of an existing model in-place.
func UpdateModelInfo(modelId string, updater func(*ModelInfo)) bool {
	staticModelMu.Lock()
	defer staticModelMu.Unlock()
	for i := range staticModelInfos {
		if staticModelInfos[i].ID == modelId {
			updater(&staticModelInfos[i])
			return true
		}
	}
	return false
}

// ResetModelInfos replaces the entire model list.
func ResetModelInfos(models []ModelInfo) {
	staticModelMu.Lock()
	defer staticModelMu.Unlock()
	staticModelInfos = make([]ModelInfo, len(models))
	copy(staticModelInfos, models)
}

// GetStaticModelInfo looks up a model by ID.
func GetStaticModelInfo(id string) *ModelInfo {
	staticModelMu.RLock()
	defer staticModelMu.RUnlock()
	for i := range staticModelInfos {
		if staticModelInfos[i].ID == id {
			return &staticModelInfos[i]
		}
	}
	return nil
}

// GetAllStaticModelInfos returns a snapshot of the current model list.
func GetAllStaticModelInfos() []ModelInfo {
	staticModelMu.RLock()
	defer staticModelMu.RUnlock()
	result := make([]ModelInfo, len(staticModelInfos))
	copy(result, staticModelInfos)
	return result
}
