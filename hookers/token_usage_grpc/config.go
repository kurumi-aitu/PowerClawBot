package main

import (
	"fmt"
	"os"
)

// Config 服务配置
type Config struct {
	// ListenAddr gRPC 监听地址
	ListenAddr string
	// BaseUrl 租户平台 API 地址
	BaseUrl string
	// TenantId 租户 ID
	TenantId string
	// ComponentId 组件 ID
	ComponentId string
	// PrivateKey RSA 私钥（PEM 格式）
	PrivateKey string
}

// LoadConfig 从环境变量加载配置
func LoadConfig() (*Config, error) {
	cfg := &Config{
		ListenAddr:  getEnv("LISTEN_ADDR", ":50051"),
		BaseUrl:     os.Getenv("BASE_URL"),
		TenantId:    os.Getenv("TENANT_ID"),
		ComponentId: os.Getenv("COMPONENT_ID"),
		PrivateKey:  os.Getenv("PRIVATE_KEY"),
	}

	if cfg.BaseUrl == "" {
		return nil, fmt.Errorf("环境变量 BASE_URL 未设置")
	}
	if cfg.TenantId == "" {
		return nil, fmt.Errorf("环境变量 TENANT_ID 未设置")
	}

	return cfg, nil
}

func getEnv(key, defaultVal string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultVal
}
