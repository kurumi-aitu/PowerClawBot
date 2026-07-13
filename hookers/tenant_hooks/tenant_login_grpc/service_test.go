package main

import (
	"os"
	"testing"

	hookproto "power-claw-bot/hookers/proto"
)

// TestMain 测试入口，初始化全局日志
func TestMain(m *testing.M) {
	// 初始化日志（输出到临时目录）
	logger = hookproto.NewLogger(os.TempDir())
	defer logger.Close()

	// 运行测试
	os.Exit(m.Run())
}

// TestAuthenticateWithTenantPlatform 测试调用租户平台认证
func TestAuthenticateWithTenantPlatform(t *testing.T) {
	// 从 hook.yaml 加载配置
	cfg, err := LoadConfig()
	if err != nil {
		t.Fatalf("加载配置失败: %v", err)
	}

	t.Logf("配置加载成功: tenantAuthUrl=%s, adminAuthUrl=%s, platformId=%s", cfg.TenantAuthUrl, cfg.AdminAuthUrl, cfg.PlatformId)

	// 创建服务实例
	service := NewTenantHookServiceImpl(cfg)

	// 测试认证（使用一个测试 token）
	// 注意：这个测试会真正调用租户平台 API，需要确保 token 有效
	token := "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiIyMDYxNzE2NTAyNjE3Nzg4NDE2Iiwic3ViIjoid2poIiwidG9rZW5JZCI6Ijc4YzU0OTk2LWNkOTgtNGJiYi1iMzUzLTZmNGU3ZTQ4MzZhMSIsImV4cCI6MTc4MTg1MDkxNywiaWF0IjoxNzgxMjQ2MTE3fQ.qH5YCHNapeL3d9YLbiShraFhVQ6ZJkIQHT0kt7Vkcn8"
	if token == "" {
		t.Skip("跳过测试：未设置 TEST_TOKEN 环境变量")
	}

	userInfo, err := service.authenticateWithTenantPlatform(token, "000000")
	if err != nil {
		t.Fatalf("认证失败: %v", err)
	}

	t.Logf("认证成功: userId=%s, userName=%s", userInfo.Id, userInfo.UserName)
}
