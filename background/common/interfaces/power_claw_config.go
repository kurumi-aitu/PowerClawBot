package interfaces

import "power-claw-bot/common/config"

// IPowerClawConfig defines the contract for the application configuration.
type IPowerClawConfig interface {
	// --- getters / setters for fields ---

	GetPort() int
	SetPort(port int)

	GetHost() string
	SetHost(host string)

	GetRootDir() string
	SetRootDir(rootDir string)

	GetUseModelContext() []config.UseModelContext
	SetUseModelContext(ctx []config.UseModelContext)

	// AddModelContext 新增单个模型配置
	AddModelContext(ctx config.UseModelContext) error

	// UpdateModelContextWithoutApiKeys 更新单个模型配置（不更新 APIKeys）
	UpdateModelContextWithoutApiKeys(ctx config.UseModelContext) error

	// RemoveModelContext 删除单个模型配置
	RemoveModelContext(modelId string) error

	// AddApiKey 为指定模型添加 API Key
	AddApiKey(modelId string, apiKey string) error

	// RemoveApiKey 按序号删除指定模型的 API Key
	RemoveApiKey(modelId string, index int) error

	GetSystemRuntimeInfo() config.RuntimeInfo
	SetSystemRuntimeInfo(info config.RuntimeInfo)

	GetVersion() string
	SetVersion(version string)

	GetIsLoaded() bool
	SetIsLoaded(loaded bool)

	GetKnowledgeRagConfig() config.KnowledgeRagConfig
	SetKnowledgeRagConfig(cfg config.KnowledgeRagConfig)

	GetEmbedConfig() config.EmbedConfig

	GetContextCompactStrategyConfig() config.ContextCompactStrategyConfig
	SetContextCompactStrategyConfig(cfg config.ContextCompactStrategyConfig)

	GetToolCallConfig() config.ToolCallConfig
	SetToolCallConfig(cfg config.ToolCallConfig)

	GetChatSettings() config.ChatSettings
	SetChatSettings(cfg config.ChatSettings)

	GetFileAccessConfig() config.FileAccessConfig
	SetFileAccessConfig(cfg config.FileAccessConfig)

	GetCorsEnabled() bool
	SetCorsEnabled(enabled bool)

	GetRegistrationWhitelist() config.RegistrationWhitelist
	SetRegistrationWhitelist(cfg config.RegistrationWhitelist)

	// --- behaviour ---

	// LoadConfig reads configuration from the given path.
	LoadConfig(configPath string)

	// SaveCustomModels persists any custom model definitions.
	SaveCustomModels()

	// SaveConfig writes the current configuration to disk.
	SaveConfig() error

	// AppendModelTokenUsage adds token usage stats for a model.
	AppendModelTokenUsage(modelId string, tokenUsage config.TokensUsage)

	// GetDatabaseConfig 获取数据库配置
	GetDatabaseConfig() config.DatabaseConfig

	// GetDefaultAdminPassword 获取默认管理员密码
	GetDefaultAdminPassword() string

	// GetIsInitDatabase 获取是否已初始化数据库
	GetIsInitDatabase() bool

	// SetIsInitDatabase 设置是否已初始化数据库
	SetIsInitDatabase(val bool)
}
