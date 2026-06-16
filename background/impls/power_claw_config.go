package impls

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/config"
	"runtime"
)

// PowerClawConfig implements interfaces.IPowerClawConfig，提供应用程序配置管理。
type PowerClawConfig struct {
	Port                         int                                 `json:"port"`
	Host                         string                              `json:"host"`
	RootDir                      string                              `json:"rootDir"`
	UseModelContext              []config.UseModelContext            `json:"useModelContext"`
	IsLoaded                     bool                                `json:"-"`
	SystemRuntimeInfo            config.RuntimeInfo                  `json:"-"`
	Version                      string                              `json:"version"`
	KnowledgeRagConfig           config.KnowledgeRagConfig           `json:"knowledgeRagConfig"`
	ContextCompactStrategyConfig config.ContextCompactStrategyConfig `json:"contextCompactStrategyConfig"`
	ToolCallConfig               config.ToolCallConfig               `json:"toolCallConfig"`
	ChatSettings                 config.ChatSettings                 `json:"chatSettings"`
	CorsEnabled                  bool
	FileAccessConfig             config.FileAccessConfig      `json:"fileAccessConfig"`
	EmbeddingConfig              config.EmbedConfig           `json:"embeddingConfig"`
	RegistrationWhitelist        config.RegistrationWhitelist `json:"registrationWhitelist"`
	DatabaseConfig               config.DatabaseConfig        `json:"databaseConfig"`
	DefaultAdminPassword         string                       `json:"defaultAdminPassword,omitempty"`
	IsInitDatabase               bool                         `json:"isInitDatabase"`
}

// NewPowerClawConfig 创建一个新的 PowerClawConfig 实例。
// configPath 为可选的配置文件路径，传空字符串则使用默认路径。
func NewPowerClawConfig(configPath string) *PowerClawConfig {
	c := &PowerClawConfig{
		Port:                         3000,
		Host:                         "0.0.0.0",
		CorsEnabled:                  true,
		Version:                      "2026.04.11",
		EmbeddingConfig:              config.DefaultEmbedConfig,
		KnowledgeRagConfig:           config.KnowledgeRagConfig{},
		ContextCompactStrategyConfig: config.DefaultContextCompactStrategyConfig(),
		ToolCallConfig:               config.DefaultToolCallConfig(),
		ChatSettings:                 config.DefaultChatSettings(),
		RegistrationWhitelist:        config.DefaultRegistrationWhitelist(),
		DatabaseConfig:               config.DefaultDatabaseConfig(),
		DefaultAdminPassword:         "qwer123456__",
	}

	c.LoadConfig(configPath)

	if c.RootDir == "" {
		c.RootDir = c.getHomeDir()
	}
	_ = os.MkdirAll(c.RootDir, 0755)

	if !c.IsLoaded {
		configPath = filepath.Join(c.RootDir, "config.json")
		c.LoadConfig(configPath)
	}

	// 加载自定义模型配置
	c.loadCustomModels()

	c.SystemRuntimeInfo = config.RuntimeInfo{
		Host:     getHostname(),
		Platform: runtime.GOOS,
		Arch:     runtime.GOARCH,
	}
	// 如果未指定嵌入模式，默认使用模型范围
	if c.EmbeddingConfig.EmbeddingMode == "" {
		c.EmbeddingConfig = config.DefaultEmbedConfig
	}

	if c.DatabaseConfig.URL == "" && c.DatabaseConfig.Type == config.DatabaseTypeSQLite {
		c.DatabaseConfig.URL = filepath.Join(c.RootDir, "data/power-claw.db")
	}

	// 如果配置未从文件加载，则保存一份默认配置
	if !c.IsLoaded {
		c.IsLoaded = true
		_ = c.SaveConfig()
	}

	return c
}

// ---------------------------------------------------------------------------
// Getters / Setters
// ---------------------------------------------------------------------------

func (c *PowerClawConfig) GetPort() int                                    { return c.Port }
func (c *PowerClawConfig) SetPort(port int)                                { c.Port = port }
func (c *PowerClawConfig) GetHost() string                                 { return c.Host }
func (c *PowerClawConfig) SetHost(host string)                             { c.Host = host }
func (c *PowerClawConfig) GetRootDir() string                              { return c.RootDir }
func (c *PowerClawConfig) SetRootDir(rootDir string)                       { c.RootDir = rootDir }
func (c *PowerClawConfig) GetUseModelContext() []config.UseModelContext    { return c.UseModelContext }
func (c *PowerClawConfig) SetUseModelContext(ctx []config.UseModelContext) { c.UseModelContext = ctx }

// AddModelContext 新增单个模型配置
func (c *PowerClawConfig) AddModelContext(ctx config.UseModelContext) error {
	for _, m := range c.UseModelContext {
		if m.ID == ctx.ID {
			return fmt.Errorf("模型 %s 已存在", ctx.ID)
		}
	}
	c.UseModelContext = append(c.UseModelContext, ctx)
	return nil
}

// GetEmbedConfig 获取嵌入配置
func (c *PowerClawConfig) GetEmbedConfig() config.EmbedConfig { return c.EmbeddingConfig }

// UpdateModelContextWithoutApiKeys 更新单个模型配置（不更新 APIKeys）
func (c *PowerClawConfig) UpdateModelContextWithoutApiKeys(ctx config.UseModelContext) error {
	for i, m := range c.UseModelContext {
		if m.ID == ctx.ID {
			c.UseModelContext[i].Temperature = ctx.Temperature
			c.UseModelContext[i].IsEnable = ctx.IsEnable
			return nil
		}
	}
	return fmt.Errorf("模型 %s 不存在", ctx.ID)
}

// RemoveModelContext 删除单个模型配置
func (c *PowerClawConfig) RemoveModelContext(modelId string) error {
	for i, m := range c.UseModelContext {
		if m.ID == modelId {
			c.UseModelContext = append(c.UseModelContext[:i], c.UseModelContext[i+1:]...)
			return nil
		}
	}
	return fmt.Errorf("模型 %s 不存在", modelId)
}

// AddApiKey 为指定模型添加 API Key，如果模型不存在则自动创建模型配置
func (c *PowerClawConfig) AddApiKey(modelId string, apiKey string) error {
	for i, m := range c.UseModelContext {
		if m.ID == modelId {
			// 检查是否已存在
			for _, key := range m.APIKeys {
				if key == apiKey {
					return fmt.Errorf("API Key 已存在")
				}
			}
			c.UseModelContext[i].APIKeys = append(c.UseModelContext[i].APIKeys, apiKey)
			return nil
		}
	}
	// 模型不存在，自动创建模型配置后再添加 API Key
	newModelCtx := config.UseModelContext{
		ID:       modelId,
		IsEnable: true,
		APIKeys:  []string{apiKey},
	}
	c.UseModelContext = append(c.UseModelContext, newModelCtx)
	return nil
}

// RemoveApiKey 按序号删除指定模型的 API Key
func (c *PowerClawConfig) RemoveApiKey(modelId string, index int) error {
	for i, m := range c.UseModelContext {
		if m.ID == modelId {
			if index < 0 || index >= len(m.APIKeys) {
				return fmt.Errorf("API Key 序号 %d 无效", index)
			}
			c.UseModelContext[i].APIKeys = append(m.APIKeys[:index], m.APIKeys[index+1:]...)
			return nil
		}
	}
	return fmt.Errorf("模型 %s 不存在", modelId)
}
func (c *PowerClawConfig) GetSystemRuntimeInfo() config.RuntimeInfo     { return c.SystemRuntimeInfo }
func (c *PowerClawConfig) SetSystemRuntimeInfo(info config.RuntimeInfo) { c.SystemRuntimeInfo = info }
func (c *PowerClawConfig) GetVersion() string                           { return c.Version }
func (c *PowerClawConfig) SetVersion(version string)                    { c.Version = version }
func (c *PowerClawConfig) GetIsLoaded() bool                            { return c.IsLoaded }
func (c *PowerClawConfig) SetIsLoaded(loaded bool)                      { c.IsLoaded = loaded }
func (c *PowerClawConfig) GetKnowledgeRagConfig() config.KnowledgeRagConfig {
	return c.KnowledgeRagConfig
}
func (c *PowerClawConfig) SetKnowledgeRagConfig(cfg config.KnowledgeRagConfig) {
	c.KnowledgeRagConfig = cfg
}
func (c *PowerClawConfig) GetContextCompactStrategyConfig() config.ContextCompactStrategyConfig {
	return c.ContextCompactStrategyConfig
}
func (c *PowerClawConfig) SetContextCompactStrategyConfig(cfg config.ContextCompactStrategyConfig) {
	c.ContextCompactStrategyConfig = cfg
}
func (c *PowerClawConfig) GetToolCallConfig() config.ToolCallConfig        { return c.ToolCallConfig }
func (c *PowerClawConfig) SetToolCallConfig(cfg config.ToolCallConfig)     { c.ToolCallConfig = cfg }
func (c *PowerClawConfig) GetChatSettings() config.ChatSettings            { return c.ChatSettings }
func (c *PowerClawConfig) SetChatSettings(cfg config.ChatSettings)         { c.ChatSettings = cfg }
func (c *PowerClawConfig) GetCorsEnabled() bool                            { return c.CorsEnabled }
func (c *PowerClawConfig) SetCorsEnabled(enabled bool)                     { c.CorsEnabled = enabled }
func (c *PowerClawConfig) GetFileAccessConfig() config.FileAccessConfig    { return c.FileAccessConfig }
func (c *PowerClawConfig) SetFileAccessConfig(cfg config.FileAccessConfig) { c.FileAccessConfig = cfg }
func (c *PowerClawConfig) GetRegistrationWhitelist() config.RegistrationWhitelist {
	return c.RegistrationWhitelist
}
func (c *PowerClawConfig) SetRegistrationWhitelist(cfg config.RegistrationWhitelist) {
	c.RegistrationWhitelist = cfg
}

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
	if err := json.Unmarshal(data, &c); err != nil {
		return
	}
	c.IsLoaded = true
}

// SaveConfig 将当前配置写入磁盘。
func (c *PowerClawConfig) SaveConfig() error {
	if c.RootDir == "" {
		return fmt.Errorf("rootDir is not set")
	}
	configPath := filepath.Join(c.RootDir, "config.json")
	data, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(configPath, data, 0644)
}

// SaveCustomModels 将自定义模型配置保存到 staticModel.json。
func (c *PowerClawConfig) SaveCustomModels() {
	customModelsPath := filepath.Join(c.RootDir, "staticModel.json")
	models := config.GetAllStaticModelInfos()
	data, err := json.MarshalIndent(models, "", "  ")
	if err != nil {
		return
	}
	_ = os.WriteFile(customModelsPath, data, 0644)
}

// GetDatabaseConfig 获取数据库配置
func (c *PowerClawConfig) GetDatabaseConfig() config.DatabaseConfig {
	return c.DatabaseConfig
}

// GetDefaultAdminPassword 获取默认管理员密码
func (c *PowerClawConfig) GetDefaultAdminPassword() string {
	if c.DefaultAdminPassword == "" {
		return "qwer123456__"
	}
	return c.DefaultAdminPassword
}

// GetIsInitDatabase 获取是否已初始化数据库
func (c *PowerClawConfig) GetIsInitDatabase() bool {
	return c.IsInitDatabase
}

// SetIsInitDatabase 设置是否已初始化数据库
func (c *PowerClawConfig) SetIsInitDatabase(val bool) {
	c.IsInitDatabase = val
}

// AppendModelTokenUsage 追加模型的 Token 用量统计。
func (c *PowerClawConfig) AppendModelTokenUsage(modelId string, tokenUsage config.TokensUsage) {
	for i := range c.UseModelContext {
		if c.UseModelContext[i].ID == modelId {
			c.UseModelContext[i].TokenUsage.PromptTokens += tokenUsage.PromptTokens
			c.UseModelContext[i].TokenUsage.CompletionTokens += tokenUsage.CompletionTokens
			c.UseModelContext[i].TokenUsage.TotalTokens += tokenUsage.TotalTokens
			c.UseModelContext[i].TokenUsage.CacheTokens += tokenUsage.CacheTokens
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
	customModelsPath := filepath.Join(c.RootDir, "staticModel.json")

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
