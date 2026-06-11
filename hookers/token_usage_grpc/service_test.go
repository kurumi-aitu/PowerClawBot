package main

import (
	"log"
	"os"
	"testing"

	"gopkg.in/yaml.v3"
)

// testTenantId 测试用租户 ID
const testTenantId = "000000"

// loadTestBaseUrl 从 hook.yaml 获取测试用的租户平台地址
func loadTestBaseUrl(t *testing.T) string {
	t.Helper()

	// 直接读取 hook.yaml 中的 base_url
	data, err := os.ReadFile("hook.yaml")
	if err != nil {
		t.Skipf("跳过测试：读取 hook.yaml 失败: %v", err)
	}

	var cfg HookConfig
	if err := yaml.Unmarshal(data, &cfg); err != nil {
		t.Skipf("跳过测试：解析 hook.yaml 失败: %v", err)
	}

	if cfg.Extra == nil {
		t.Skip("跳过测试：hook.yaml extra 未配置")
	}

	baseUrl, _ := cfg.Extra["base_url"].(string)
	if baseUrl == "" {
		t.Skip("跳过测试：base_url 未配置")
	}

	return baseUrl
}

// loadTestSecretKey 从 hook.yaml 获取测试用的 secret_key
func loadTestSecretKey(t *testing.T) string {
	t.Helper()

	data, err := os.ReadFile("hook.yaml")
	if err != nil {
		t.Skipf("跳过测试：读取 hook.yaml 失败: %v", err)
	}

	var cfg HookConfig
	if err := yaml.Unmarshal(data, &cfg); err != nil {
		t.Skipf("跳过测试：解析 hook.yaml 失败: %v", err)
	}

	if cfg.Extra == nil {
		t.Skip("跳过测试：hook.yaml extra 未配置")
	}

	key, _ := cfg.Extra["secret_key"].(string)
	if key == "" {
		t.Skip("跳过测试：secret_key 未配置")
	}

	return key
}

// loadTestPlatformId 从 hook.yaml 获取测试用的 platform_id
func loadTestPlatformId(t *testing.T) string {
	t.Helper()

	data, err := os.ReadFile("hook.yaml")
	if err != nil {
		t.Skipf("跳过测试：读取 hook.yaml 失败: %v", err)
	}

	var cfg HookConfig
	if err := yaml.Unmarshal(data, &cfg); err != nil {
		t.Skipf("跳过测试：解析 hook.yaml 失败: %v", err)
	}

	log.Printf("cfg.Extra: %v", cfg.Extra)

	if cfg.Extra == nil {
		t.Skip("跳过测试：hook.yaml extra 未配置")
	}
	// 更新为 platform_id
	id, _ := cfg.Extra["platform_id"].(string)
	if id == "" {
		t.Skip("跳过测试：platform_id 未配置")
	}

	return id
}

// TestGetBalance 测试查询租户余额接口
func TestGetBalance(t *testing.T) {
	baseUrl := loadTestBaseUrl(t)
	platformId := loadTestPlatformId(t)
	secretKey := loadTestSecretKey(t)

	balance, err := getBalance(baseUrl, platformId, testTenantId, secretKey)
	if err != nil {
		t.Fatalf("查询余额失败: %v", err)
	}

	t.Logf("租户 %s 余额: %.2f", testTenantId, balance)
}

// TestConsumeUsage 测试提交用量消耗接口
func TestConsumeUsage(t *testing.T) {
	baseUrl := loadTestBaseUrl(t)
	secretKey := loadTestSecretKey(t)
	platformId := loadTestPlatformId(t)

	err := consumeUsage(baseUrl, testTenantId, platformId, secretKey)
	if err != nil {
		t.Fatalf("提交用量消耗失败: %v", err)
	}

	t.Logf("租户 %s 用量消耗提交成功", testTenantId)
}
