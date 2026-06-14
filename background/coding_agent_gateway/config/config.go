package config

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"

	"github.com/joho/godotenv"
)

// GitType Git 平台类型
type GitType string

const (
	// GitTypeGitHub GitHub 平台
	GitTypeGitHub GitType = "github"
	// GitTypeGitee Gitee 平台
	GitTypeGitee GitType = "gitee"
	// GitTypeCNB CNB 平台
	GitTypeCNB GitType = "cnb"
)

// Config coding_agent_gateway 全局配置
type Config struct {
	// 根目录（所有数据存放位置）
	RootDir string
	// 服务端口
	Port int
	// 服务主机
	Host string
	// CORS 是否启用
	CorsEnabled bool
	// CORS 允许的来源列表（逗号分隔），为空时允许所有来源
	CorsOrigins string
	// 主 gateway 服务地址
	GatewayBaseURL string
	// 默认包管理器
	DefaultPackageManager string
	// Git 平台类型（github、gitee、cnb）
	GitType GitType
	// Git 仓库基础地址（如 https://cnb.cool/{org}）
	GitBaseURL string
	// Git API 地址（如 https://api.cnb.cool/{org}）
	GitAPIURL string
	// Git 用户名
	GitUserName string
	// Git 邮箱
	GitEmail string
	// Git 密码/token
	GitPassword string
	// 文件上传大小限制（字节），默认 10MB
	MaxUploadSize int64
}

// 全局配置实例
var globalConfig *Config

// LoadEnvFile 从 exe 同级目录下的 .env 文件加载环境变量
// 使用 godotenv 库，支持多行值、转义字符等标准 dotenv 语法
// 仅当对应环境变量未设置时生效，不会覆盖已有环境变量
func LoadEnvFile() {
	exePath, err := os.Executable()
	if err != nil {
		return
	}
	envPath := filepath.Join(filepath.Dir(exePath), ".env")

	// 使用 godotenv 加载，SetEnviron 表示不覆盖已有环境变量
	_ = godotenv.Load(envPath)
}

// Load 从环境变量加载配置
func Load() *Config {
	// 获取 exe 所在目录
	exePath, err := os.Executable()
	if err != nil {
		exePath = "."
	}
	exeDir := filepath.Dir(exePath)
	// 默认 RootDir 为 exe 所在目录下的 RootDir
	defaultRootDir := filepath.Join(exeDir, "RootDir")

	cfg := &Config{
		RootDir:               getEnvStr("CODING_AGENT_ROOT_DIR", defaultRootDir),
		Port:                  getEnvInt("CODING_AGENT_PORT", 3001),
		Host:                  getEnvStr("CODING_AGENT_HOST", "0.0.0.0"),
		CorsEnabled:           getEnvBool("CODING_AGENT_CORS_ENABLED", true),
		CorsOrigins:           getEnvStr("CODING_AGENT_CORS_ORIGINS", ""),
		GatewayBaseURL:        getEnvStr("GATEWAY_BASE_URL", "http://localhost:3000/api"),
		DefaultPackageManager: getEnvStr("DEFAULT_PACKAGE_MANAGER", "bun"),
		GitType:               GitType(getEnvStr("GIT_TYPE", "github")),
		GitBaseURL:            getEnvStr("GIT_BASE_URL", ""),
		GitAPIURL:             getEnvStr("GIT_API_URL", ""),
		GitUserName:           getEnvStr("GIT_USER_NAME", ""),
		GitEmail:              getEnvStr("GIT_EMAIL", ""),
		GitPassword:           getEnvStr("GIT_PASSWORD", ""),
		MaxUploadSize:         getEnvInt64("MAX_UPLOAD_SIZE", 10*1024*1024),
	}

	// 确保 RootDir 存在
	os.MkdirAll(cfg.RootDir, 0755)

	globalConfig = cfg
	return cfg
}

// Validate 校验配置是否完整
// 返回所有警告和错误信息
func (c *Config) Validate() (warnings []string, errors []string) {
	// 必需配置
	if c.GatewayBaseURL == "" {
		errors = append(errors, "GATEWAY_BASE_URL 未配置")
	}

	// Git 相关配置（如果启用了 Git 功能）
	if c.GitType != "" {
		if c.GitBaseURL == "" {
			warnings = append(warnings, "GIT_BASE_URL 未配置，Git 功能将不可用")
		}
		if c.GitUserName == "" {
			warnings = append(warnings, "GIT_USER_NAME 未配置，Git 提交将使用默认用户")
		}
		if c.GitEmail == "" {
			warnings = append(warnings, "GIT_EMAIL 未配置，Git 提交将使用默认邮箱")
		}
		if c.GitPassword == "" {
			warnings = append(warnings, "GIT_PASSWORD 未配置，Git 推送功能将不可用")
		}
	}

	// 端口范围校验
	if c.Port < 1 || c.Port > 65535 {
		errors = append(errors, fmt.Sprintf("CODING_AGENT_PORT 端口无效: %d", c.Port))
	}

	return warnings, errors
}

// MustLoad 加载配置并校验，如果有错误则 panic
func MustLoad() *Config {
	cfg := Load()

	warnings, errors := cfg.Validate()

	// 打印警告
	for _, w := range warnings {
		fmt.Printf("[配置警告] %s\n", w)
	}

	// 如果有错误，panic
	if len(errors) > 0 {
		for _, e := range errors {
			fmt.Printf("[配置错误] %s\n", e)
		}
		panic("配置校验失败，请检查环境变量或 .env 文件")
	}

	return cfg
}

// Get 获取全局配置实例
func Get() *Config {
	if globalConfig == nil {
		return Load()
	}
	return globalConfig
}

// String 返回配置的字符串表示（用于日志）
// 注意：密码不输出到日志
func (c *Config) String() string {
	return fmt.Sprintf(
		"RootDir=%s, Port=%d, Host=%s, CorsEnabled=%v, CorsOrigins=%s, GatewayBaseURL=%s, GitType=%s, GitBaseURL=%s, GitAPIURL=%s, GitUserName=%s, GitEmail=%s, MaxUploadSize=%d",
		c.RootDir, c.Port, c.Host, c.CorsEnabled, c.CorsOrigins, c.GatewayBaseURL, c.GitType, c.GitBaseURL, c.GitAPIURL, c.GitUserName, c.GitEmail, c.MaxUploadSize,
	)
}

// getEnvStr 从环境变量获取字符串值，如果不存在返回默认值
func getEnvStr(key, defaultVal string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultVal
}

// getEnvInt 从环境变量获取整数值，如果不存在或解析失败返回默认值
func getEnvInt(key string, defaultVal int) int {
	if val := os.Getenv(key); val != "" {
		if intVal, err := strconv.Atoi(val); err == nil {
			return intVal
		}
	}
	return defaultVal
}

// getEnvBool 从环境变量获取布尔值，如果不存在或解析失败返回默认值
func getEnvBool(key string, defaultVal bool) bool {
	if val := os.Getenv(key); val != "" {
		if boolVal, err := strconv.ParseBool(val); err == nil {
			return boolVal
		}
	}
	return defaultVal
}

// getEnvInt64 从环境变量获取 64 位整数值，如果不存在或解析失败返回默认值
func getEnvInt64(key string, defaultVal int64) int64 {
	if val := os.Getenv(key); val != "" {
		if intVal, err := strconv.ParseInt(val, 10, 64); err == nil {
			return intVal
		}
	}
	return defaultVal
}
