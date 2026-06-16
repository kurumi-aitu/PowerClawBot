package main

import (
	"fmt"
	"os"
	"path/filepath"

	"gopkg.in/yaml.v3"
)

// HookConfig hook.yaml 配置结构
type HookConfig struct {
	Name       string                 `yaml:"name"`
	Describe   string                 `yaml:"describe"`
	HookType   string                 `yaml:"hookType"`
	HookPoints []string               `yaml:"hookPoints"`
	Enable     bool                   `yaml:"enable"`
	ListenPort int                    `yaml:"listenPort"`
	Extra      map[string]interface{} `yaml:"extra"`
}

// Config 服务配置
type Config struct {
	// ListenPort gRPC 监听端口
	ListenPort int
	// TenantAuthUrl 租户平台租户认证 API 地址（需要 Tenant-Id）
	TenantAuthUrl string
	// AdminAuthUrl 租户平台管理员认证 API 地址（通过 Platform-Id）
	AdminAuthUrl string
	// PlatformId 平台ID（管理员认证时使用）
	PlatformId string
}

// LoadConfig 从 hook.yaml 和环境变量加载配置
// 优先级：环境变量 > hook.yaml extra 字段
func LoadConfig() (*Config, error) {
	cfg := &Config{}

	// 尝试从 hook.yaml 读取配置
	hookCfg, err := loadHookConfig()
	if err != nil {
		return nil, fmt.Errorf("加载 hook.yaml 失败: %w", err)
	}

	// listenPort 是必填字段
	if hookCfg.ListenPort <= 0 {
		return nil, fmt.Errorf("listenPort 未配置或无效（必须在 hook.yaml 中明确设置）")
	}
	cfg.ListenPort = hookCfg.ListenPort

	if hookCfg.Extra != nil {
		extra := hookCfg.Extra

		if v, ok := extra["tenant_auth_url"].(string); ok {
			cfg.TenantAuthUrl = v
		}
		if v, ok := extra["admin_auth_url"].(string); ok {
			cfg.AdminAuthUrl = v
		}
		if v, ok := extra["platform_id"].(string); ok {
			cfg.PlatformId = v
		}
	}

	// 环境变量覆盖配置文件
	if v := os.Getenv("LISTEN_PORT"); v != "" {
		port := 0
		if _, err := fmt.Sscanf(v, "%d", &port); err == nil && port > 0 {
			cfg.ListenPort = port
		}
	}
	if v := os.Getenv("TENANT_AUTH_URL"); v != "" {
		cfg.TenantAuthUrl = v
	}
	if v := os.Getenv("ADMIN_AUTH_URL"); v != "" {
		cfg.AdminAuthUrl = v
	}
	if v := os.Getenv("PLATFORM_ID"); v != "" {
		cfg.PlatformId = v
	}

	// 验证必填配置
	if cfg.TenantAuthUrl == "" {
		return nil, fmt.Errorf("tenant_auth_url 未配置（设置环境变量 TENANT_AUTH_URL 或在 hook.yaml extra 中配置）")
	}
	if cfg.AdminAuthUrl == "" {
		return nil, fmt.Errorf("admin_auth_url 未配置（设置环境变量 ADMIN_AUTH_URL 或在 hook.yaml extra 中配置）")
	}

	return cfg, nil
}

// loadHookConfig 从当前目录或可执行文件目录加载 hook.yaml
func loadHookConfig() (*HookConfig, error) {
	// 尝试多个可能的路径
	paths := []string{
		"hook.yaml",
	}

	// 获取可执行文件所在目录
	execPath, err := os.Executable()
	if err == nil {
		execDir := filepath.Dir(execPath)
		paths = append(paths, filepath.Join(execDir, "hook.yaml"))
	}

	// 获取当前工作目录
	cwd, err := os.Getwd()
	if err == nil {
		paths = append(paths, filepath.Join(cwd, "hook.yaml"))
	}

	for _, p := range paths {
		data, err := os.ReadFile(p)
		if err != nil {
			continue
		}

		var cfg HookConfig
		if err := yaml.Unmarshal(data, &cfg); err != nil {
			continue
		}

		return &cfg, nil
	}

	return nil, fmt.Errorf("未找到 hook.yaml")
}
