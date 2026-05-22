package impls

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"

	"power-claw-bot/common/config"
)

// PowerClawConfig implements interfaces.IPowerClawConfig，提供应用程序配置管理。
type PowerClawConfig struct {
	port                       int
	host                       string
	rootDir                    string
	useModelContext            []config.UseModelContext
	isLoaded                   bool
	systemRuntimeInfo          config.RuntimeInfo
	version                    string
	knowledgeRagConfig         config.KnowledgeRagConfig
	contextCompactStrategyConfig config.ContextCompactStrategyConfig
	toolCallConfig             config.ToolCallConfig
	chatSettings               config.ChatSettings
	corsEnabled                bool
}

// NewPowerClawConfig 创建一个新的 PowerClawConfig 实例。
// configPath 为可选的配置文件路径，传空字符串则使用默认路径。
func NewPowerClawConfig(configPath string) *PowerClawConfig {
	c := &PowerClawConfig{
		port:        3000,
		host:        "0.0.0.0",
		corsEnabled: true,
		version:     "2026.04.11",
		knowledgeRagConfig: config.KnowledgeRagConfig{
			EmbeddingMode:       config.EmbeddingModeModelScope,
			ModelName:           "damo/nlp_corom_sentence-embedding_chinese-base",
			TopK:                5,
			ConfidenceThreshold: 0.05,
			ChunkSize:           1000,
			ChunkOverlap:        200,
		},
		contextCompactStrategyConfig: config.DefaultContextCompactStrategyConfig(),
		toolCallConfig:               config.DefaultToolCallConfig(),
		chatSettings:                 config.DefaultChatSettings(),
	}

	c.LoadConfig(configPath)

	if c.rootDir == "" {
		c.rootDir = c.getHomeDir()
	}
	_ = os.MkdirAll(c.rootDir, 0755)

	if !c.isLoaded {
		configPath = filepath.Join(c.rootDir, "config.json")
		c.LoadConfig(configPath)
	}

	// 加载自定义模型配置
	c.loadCustomModels()

	c.systemRuntimeInfo = config.RuntimeInfo{
		Host:     getHostname(),
		Platform: runtime.GOOS,
		Arch:     runtime.GOARCH,
	}

	// 初始化上传目录
	if c.knowledgeRagConfig.UploadDir == "" {
		c.knowledgeRagConfig.UploadDir = filepath.Join(c.rootDir, "knowledge", "uploads")
	}

	// 如果配置未从文件加载，则保存一份默认配置
	if !c.isLoaded {
		defaultConfigPath := filepath.Join(c.rootDir, "config.json")
		data, err := json.MarshalIndent(c.toJSON(), "", "  ")
		if err == nil {
			_ = os.WriteFile(defaultConfigPath, data, 0644)
		}
		c.isLoaded = true
	}

	return c
}

// ---------------------------------------------------------------------------
// Getters / Setters
// ---------------------------------------------------------------------------

func (c *PowerClawConfig) GetPort() int                         { return c.port }
func (c *PowerClawConfig) SetPort(port int)                     { c.port = port }
func (c *PowerClawConfig) GetHost() string                      { return c.host }
func (c *PowerClawConfig) SetHost(host string)                  { c.host = host }
func (c *PowerClawConfig) GetRootDir() string                   { return c.rootDir }
func (c *PowerClawConfig) SetRootDir(rootDir string)            { c.rootDir = rootDir }
func (c *PowerClawConfig) GetUseModelContext() []config.UseModelContext { return c.useModelContext }
func (c *PowerClawConfig) SetUseModelContext(ctx []config.UseModelContext) { c.useModelContext = ctx }

// AddModelContext 新增单个模型配置
func (c *PowerClawConfig) AddModelContext(ctx config.UseModelContext) error {
	for _, m := range c.useModelContext {
		if m.ID == ctx.ID {
			return fmt.Errorf("模型 %s 已存在", ctx.ID)
		}
	}
	c.useModelContext = append(c.useModelContext, ctx)
	return nil
}

// UpdateModelContextWithoutApiKeys 更新单个模型配置（不更新 APIKeys）
func (c *PowerClawConfig) UpdateModelContextWithoutApiKeys(ctx config.UseModelContext) error {
	for i, m := range c.useModelContext {
		if m.ID == ctx.ID {
			c.useModelContext[i].Temperature = ctx.Temperature
			c.useModelContext[i].IsEnable = ctx.IsEnable
			return nil
		}
	}
	return fmt.Errorf("模型 %s 不存在", ctx.ID)
}

// RemoveModelContext 删除单个模型配置
func (c *PowerClawConfig) RemoveModelContext(modelId string) error {
	for i, m := range c.useModelContext {
		if m.ID == modelId {
			c.useModelContext = append(c.useModelContext[:i], c.useModelContext[i+1:]...)
			return nil
		}
	}
	return fmt.Errorf("模型 %s 不存在", modelId)
}

// AddApiKey 为指定模型添加 API Key，如果模型不存在则自动创建模型配置
func (c *PowerClawConfig) AddApiKey(modelId string, apiKey string) error {
	for i, m := range c.useModelContext {
		if m.ID == modelId {
			// 检查是否已存在
			for _, key := range m.APIKeys {
				if key == apiKey {
					return fmt.Errorf("API Key 已存在")
				}
			}
			c.useModelContext[i].APIKeys = append(c.useModelContext[i].APIKeys, apiKey)
			return nil
		}
	}
	// 模型不存在，自动创建模型配置后再添加 API Key
	newModelCtx := config.UseModelContext{
		ID:       modelId,
		IsEnable: true,
		APIKeys:  []string{apiKey},
	}
	c.useModelContext = append(c.useModelContext, newModelCtx)
	return nil
}

// RemoveApiKey 删除指定模型的 API Key
func (c *PowerClawConfig) RemoveApiKey(modelId string, apiKey string) error {
	for i, m := range c.useModelContext {
		if m.ID == modelId {
			for j, key := range m.APIKeys {
				if key == apiKey {
					c.useModelContext[i].APIKeys = append(m.APIKeys[:j], m.APIKeys[j+1:]...)
					return nil
				}
			}
			return fmt.Errorf("未找到匹配的 API Key")
		}
	}
	return fmt.Errorf("模型 %s 不存在", modelId)
}
func (c *PowerClawConfig) GetSystemRuntimeInfo() config.RuntimeInfo   { return c.systemRuntimeInfo }
func (c *PowerClawConfig) SetSystemRuntimeInfo(info config.RuntimeInfo) { c.systemRuntimeInfo = info }
func (c *PowerClawConfig) GetVersion() string                   { return c.version }
func (c *PowerClawConfig) SetVersion(version string)            { c.version = version }
func (c *PowerClawConfig) GetIsLoaded() bool                    { return c.isLoaded }
func (c *PowerClawConfig) SetIsLoaded(loaded bool)              { c.isLoaded = loaded }
func (c *PowerClawConfig) GetKnowledgeRagConfig() config.KnowledgeRagConfig { return c.knowledgeRagConfig }
func (c *PowerClawConfig) SetKnowledgeRagConfig(cfg config.KnowledgeRagConfig) { c.knowledgeRagConfig = cfg }
func (c *PowerClawConfig) GetContextCompactStrategyConfig() config.ContextCompactStrategyConfig { return c.contextCompactStrategyConfig }
func (c *PowerClawConfig) SetContextCompactStrategyConfig(cfg config.ContextCompactStrategyConfig) { c.contextCompactStrategyConfig = cfg }
func (c *PowerClawConfig) GetToolCallConfig() config.ToolCallConfig { return c.toolCallConfig }
func (c *PowerClawConfig) SetToolCallConfig(cfg config.ToolCallConfig) { c.toolCallConfig = cfg }
func (c *PowerClawConfig) GetChatSettings() config.ChatSettings  { return c.chatSettings }
func (c *PowerClawConfig) SetChatSettings(cfg config.ChatSettings) { c.chatSettings = cfg }
func (c *PowerClawConfig) GetCorsEnabled() bool                  { return c.corsEnabled }
func (c *PowerClawConfig) SetCorsEnabled(enabled bool)           { c.corsEnabled = enabled }

// ---------------------------------------------------------------------------
// 配置文件操作
// ---------------------------------------------------------------------------

// LoadConfig 从指定路径加载配置文件。
func (c *PowerClawConfig) LoadConfig(configPath string) {
	if configPath == "" {
		return
	}
	data, err := os.ReadFile(configPath)
	if err != nil {
		return
	}

	var fileCfg struct {
		Port                       *int                              `json:"port"`
		Host                       *string                           `json:"host"`
		RootDir                    *string                           `json:"rootDir"`
		CorsEnabled                *bool                             `json:"corsEnabled"`
		UseModelContext            []config.UseModelContext           `json:"useModelContext"`
		KnowledgeRagConfig         *config.KnowledgeRagConfig        `json:"knowledgeRagConfig"`
		ContextCompactStrategyConfig *config.ContextCompactStrategyConfig `json:"contextCompactStrategyConfig"`
		ToolCallConfig             *config.ToolCallConfig             `json:"toolCallConfig"`
		ChatSettings               *config.ChatSettings               `json:"chatSettings"`
	}

	if err := json.Unmarshal(data, &fileCfg); err != nil {
		return
	}

	if fileCfg.RootDir != nil {
		c.rootDir = *fileCfg.RootDir
	}
	if fileCfg.UseModelContext != nil {
		c.useModelContext = fileCfg.UseModelContext
	}
	if fileCfg.KnowledgeRagConfig != nil {
		c.knowledgeRagConfig = *fileCfg.KnowledgeRagConfig
	}
	if fileCfg.ContextCompactStrategyConfig != nil {
		c.contextCompactStrategyConfig = *fileCfg.ContextCompactStrategyConfig
	}
	if fileCfg.ToolCallConfig != nil {
		c.toolCallConfig = *fileCfg.ToolCallConfig
	}
	if fileCfg.ChatSettings != nil {
		c.chatSettings = *fileCfg.ChatSettings
	}
	if fileCfg.Port != nil {
		c.port = *fileCfg.Port
	}
	if fileCfg.Host != nil {
		c.host = *fileCfg.Host
	}
	if fileCfg.CorsEnabled != nil {
		c.corsEnabled = *fileCfg.CorsEnabled
	}
	c.isLoaded = true
}

// SaveConfig 将当前配置写入磁盘。
func (c *PowerClawConfig) SaveConfig() error {
	if c.rootDir == "" {
		return fmt.Errorf("rootDir is not set")
	}
	configPath := filepath.Join(c.rootDir, "config.json")
	data, err := json.MarshalIndent(c.toJSON(), "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(configPath, data, 0644)
}

// SaveCustomModels 将自定义模型配置保存到 staticModel.json。
func (c *PowerClawConfig) SaveCustomModels() {
	customModelsPath := filepath.Join(c.rootDir, "staticModel.json")
	models := config.GetAllStaticModelInfos()
	data, err := json.MarshalIndent(models, "", "  ")
	if err != nil {
		return
	}
	_ = os.WriteFile(customModelsPath, data, 0644)
}

// AppendModelTokenUsage 追加模型的 Token 用量统计。
func (c *PowerClawConfig) AppendModelTokenUsage(modelId string, tokenUsage config.TokensUsage) {
	for i := range c.useModelContext {
		if c.useModelContext[i].ID == modelId {
			c.useModelContext[i].TokenUsage.PromptTokens += tokenUsage.PromptTokens
			c.useModelContext[i].TokenUsage.CompletionTokens += tokenUsage.CompletionTokens
			c.useModelContext[i].TokenUsage.TotalTokens += tokenUsage.TotalTokens
			c.useModelContext[i].TokenUsage.CacheTokens += tokenUsage.CacheTokens
			break
		}
	}
	c.SaveCustomModels()
}

// ---------------------------------------------------------------------------
// 内部辅助方法
// ---------------------------------------------------------------------------

// loadCustomModels 从 staticModel.json 加载自定义模型配置。
func (c *PowerClawConfig) loadCustomModels() {
	customModelsPath := filepath.Join(c.rootDir, "staticModel.json")

	data, err := os.ReadFile(customModelsPath)
	if err != nil {
		// 文件不存在或读取失败，使用内置默认模型并写入文件
		config.ResetModelInfos(config.GetBuiltinModelInfos())
		c.SaveCustomModels()
		return
	}

	var models []config.ModelInfo
	if err := json.Unmarshal(data, &models); err != nil {
		// 解析失败，使用内置默认模型并写入文件
		config.ResetModelInfos(config.GetBuiltinModelInfos())
		c.SaveCustomModels()
		return
	}

	// 完全替换：使用文件中的模型列表
	config.ResetModelInfos(models)
}

// getHomeDir 获取用户主目录下的应用数据目录。
func (c *PowerClawConfig) getHomeDir() string {
	home, _ := os.UserHomeDir()
	switch runtime.GOOS {
	case "windows":
		return filepath.Join(home, "AppData", "Roaming", ".power-claw-bot")
	case "darwin":
		return filepath.Join(home, "Library", "Application Support", ".power-claw-bot")
	default:
		return filepath.Join(home, ".power-claw-bot")
	}
}

// getHostname 安全获取主机名。
func getHostname() string {
	name, err := os.Hostname()
	if err != nil {
		return "unknown"
	}
	return name
}

// toJSON 用于 JSON 序列化的中间结构体。
func (c *PowerClawConfig) toJSON() interface{} {
	return struct {
		Port                         int                                `json:"port"`
		Host                         string                             `json:"host"`
		RootDir                      string                             `json:"rootDir"`
		CorsEnabled                  bool                               `json:"corsEnabled"`
		UseModelContext              []config.UseModelContext             `json:"useModelContext"`
		Version                      string                             `json:"version"`
		KnowledgeRagConfig           config.KnowledgeRagConfig           `json:"knowledgeRagConfig"`
		ContextCompactStrategyConfig config.ContextCompactStrategyConfig `json:"contextCompactStrategyConfig"`
		ToolCallConfig               config.ToolCallConfig               `json:"toolCallConfig"`
		ChatSettings                 config.ChatSettings                 `json:"chatSettings"`
	}{
		Port:                         c.port,
		Host:                         c.host,
		RootDir:                      c.rootDir,
		CorsEnabled:                  c.corsEnabled,
		UseModelContext:              c.useModelContext,
		Version:                      c.version,
		KnowledgeRagConfig:           c.knowledgeRagConfig,
		ContextCompactStrategyConfig: c.contextCompactStrategyConfig,
		ToolCallConfig:               c.toolCallConfig,
		ChatSettings:                 c.chatSettings,
	}
}
