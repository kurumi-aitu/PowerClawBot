package config

import (
	"sync"
)

// 内置模型列表（用于判断模型是否可删除）
var builtinModelInfos = []ModelInfo{
	// deepseek
	{
		ID: "deepseek-chat", CompanyName: "DeepSeek", Vendor: "deepseek", ModelName: "deepseek-chat",
		Description: "DeepSeek-V3 通用对话模型，擅长通用对话、文本生成、翻译、推理等任务",
		BaseURL:     "https://api.deepseek.com", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage},
		Reasoning: false, MaxContextTokenLength: 128000,
	},
	{
		ID: "deepseek-flush", CompanyName: "DeepSeek", Vendor: "deepseek", ModelName: "deepseek-flush",
		Description: "DeepSeek-R1 推理模型，在数学、代码、逻辑推理等任务上表现优异",
		BaseURL:     "https://api.deepseek.com", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage},
		Reasoning: true, MaxContextTokenLength: 128000,
	},
	{
		ID: "deepseek-v4-pro", CompanyName: "DeepSeek", Vendor: "deepseek", ModelName: "deepseek-v4-pro",
		Description: "DeepSeek-V4 Pro 模型，更加强大和专业的模型，在数学、代码、逻辑推理等任务上表现优异",
		BaseURL:     "https://api.deepseek.com", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage},
		Reasoning: true, MaxContextTokenLength: 1280000,
	},
	// qwen
	{
		ID: "qwen-turbo", CompanyName: "阿里云", Vendor: "qwen", ModelName: "qwen-turbo",
		Description: "通义千问 Turbo 版本，平衡性能与成本，适合大多数场景",
		BaseURL:     "https://dashscope.aliyuncs.com/compatible-mode/v1", Supports: []ModelAbility{ModelAbilityText},
		Reasoning: false, MaxContextTokenLength: 128000,
	},
	{
		ID: "qwen3.6-plus", CompanyName: "阿里云", Vendor: "qwen", ModelName: "qwen3.6-plus",
		Description: "通义千问 Plus 版本，更强的理解和生成能力",
		BaseURL:     "https://dashscope.aliyuncs.com/compatible-mode/v1", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage},
		Reasoning: false, MaxContextTokenLength: 128000,
	},
	{
		ID: "kimi-k2.5", CompanyName: "月之暗面", Vendor: "kimi", ModelName: "kimi-k2.5",
		Description: "Kimi K2.5 多模态模型，支持超长上下文（最高 256K），擅长长文档处理和多模态理解",
		BaseURL:     "https://api.moonshot.cn/v1", Supports: []ModelAbility{ModelAbilityText, ModelAbilityImage, ModelAbilityDocument},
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

// IsBuiltinModel 判断模型 ID 是否属于内置列表
func IsBuiltinModel(modelId string) bool {
	for _, m := range builtinModelInfos {
		if m.ID == modelId {
			return true
		}
	}
	return false
}

// GetBuiltinModelInfos 返回内置模型列表的副本
func GetBuiltinModelInfos() []ModelInfo {
	result := make([]ModelInfo, len(builtinModelInfos))
	copy(result, builtinModelInfos)
	return result
}

// AddCustomModel 注册自定义模型，如果 ID 已存在则忽略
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

// RemoveCustomModel 移除自定义模型，内置模型不可删除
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

// UpdateModelInfo 就地更新已有模型的字段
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

// ResetModelInfos 替换整个模型列表
func ResetModelInfos(models []ModelInfo) {
	staticModelMu.Lock()
	defer staticModelMu.Unlock()
	staticModelInfos = make([]ModelInfo, len(models))
	copy(staticModelInfos, models)
}

// GetStaticModelInfo 根据 ID 查找模型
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

// GetAllStaticModelInfos 返回当前模型列表的快照
func GetAllStaticModelInfos() []ModelInfo {
	staticModelMu.RLock()
	defer staticModelMu.RUnlock()
	result := make([]ModelInfo, len(staticModelInfos))
	copy(result, staticModelInfos)
	return result
}
