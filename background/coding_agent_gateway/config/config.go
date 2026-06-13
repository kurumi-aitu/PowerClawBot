package config

import (
	"bufio"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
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
}

// 全局配置实例
var globalConfig *Config

// LoadEnvFile 从 exe 同级目录下的 .env 文件加载环境变量
// 如果 .env 文件不存在则跳过，不报错
// 文件格式：KEY=VALUE，支持 # 注释，支持空行
func LoadEnvFile() {
	exePath, err := os.Executable()
	if err != nil {
		return
	}
	envPath := filepath.Join(filepath.Dir(exePath), ".env")

	file, err := os.Open(envPath)
	if err != nil {
		// .env 文件不存在时静默跳过
		return
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		// 跳过空行和注释
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		// 解析 KEY=VALUE
		idx := strings.Index(line, "=")
		if idx <= 0 {
			continue
		}
		key := strings.TrimSpace(line[:idx])
		value := strings.TrimSpace(line[idx+1:])
		// 去除值两端的引号
		if len(value) >= 2 && ((value[0] == '"' && value[len(value)-1] == '"') || (value[0] == '\'' && value[len(value)-1] == '\'')) {
			value = value[1 : len(value)-1]
		}
		// 仅当环境变量未设置时才写入，避免覆盖已有环境变量
		if os.Getenv(key) == "" {
			os.Setenv(key, value)
		}
	}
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
		GatewayBaseURL:        getEnvStr("GATEWAY_BASE_URL", "http://localhost:3000/api"),
		DefaultPackageManager: getEnvStr("DEFAULT_PACKAGE_MANAGER", "bun"),
		GitType:               GitType(getEnvStr("GIT_TYPE", "github")),
		GitBaseURL:            getEnvStr("GIT_BASE_URL", ""),
		GitAPIURL:             getEnvStr("GIT_API_URL", ""),
		GitUserName:           getEnvStr("GIT_USER_NAME", ""),
		GitEmail:              getEnvStr("GIT_EMAIL", ""),
		GitPassword:           getEnvStr("GIT_PASSWORD", ""),
	}

	// 确保 RootDir 存在
	os.MkdirAll(cfg.RootDir, 0755)

	globalConfig = cfg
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
		"RootDir=%s, Port=%d, Host=%s, CorsEnabled=%v, GatewayBaseURL=%s, GitType=%s, GitBaseURL=%s, GitAPIURL=%s, GitUserName=%s, GitEmail=%s",
		c.RootDir, c.Port, c.Host, c.CorsEnabled, c.GatewayBaseURL, c.GitType, c.GitBaseURL, c.GitAPIURL, c.GitUserName, c.GitEmail,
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
