// token_usage 是一个 goPlugin 类型的钩子插件
// 用于与租户平台交互，提供余额检查和 token 用量消耗功能
//
// 触发点：
//   - before_session_message: 记录当前 token 用量，检查租户余额
//   - after_session_message: 计算本轮消耗，提交到租户平台
package main

import (
	"bytes"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"

	"power-claw-bot/hookers"
)

// pluginConfig 插件配置（从 hook.yaml 的 extra 字段解析）
type pluginConfig struct {
	// BaseUrl 租户平台 API 地址
	BaseUrl string
	// PrivateKey RSA 私钥（PEM 格式），用于 consume_usage 签名
	PrivateKey string
	// ComponentId 组件 ID
	ComponentId string
	// TenantId 租户 ID
	TenantId string
}

// sessionCache 会话级缓存，用于 before/after 之间的数据传递
var sessionCache = struct {
	sync.RWMutex
	data map[string]*cachedSession
}{data: make(map[string]*cachedSession)}

// cachedSession 缓存的会话信息
type cachedSession struct {
	// BeforeTokens before_session_message 时记录的 token 用量
	BeforeTokens int
	// TenantId 租户 ID
	TenantId string
	// RecordedAt 记录时间
	RecordedAt time.Time
}

// config 全局插件配置，在 Init 时设置
var config *pluginConfig

// tenantBalanceResp 租户余额响应
type tenantBalanceResp struct {
	Success bool `json:"success"`
	Data    struct {
		TenantId string  `json:"tenantId"`
		Amount   float64 `json:"amount"`
	} `json:"data"`
	Error string `json:"error,omitempty"`
}

// consumeUsageReq 用量消耗请求
type consumeUsageReq struct {
	TenantId    string `json:"tenantId"`
	ComponentId string `json:"componentId"`
	Timestamp   int64  `json:"timestamp"`
	Sk          string `json:"sk"`
}

// consumeUsageResp 用量消耗响应
type consumeUsageResp struct {
	Success bool   `json:"success"`
	Message string `json:"message,omitempty"`
	Error   string `json:"error,omitempty"`
}

func main() {
	// Go plugin 必须有 main 函数，但实际逻辑通过导出函数调用
}

// Init 插件初始化函数（可选）
// 由 GoPluginHooker 在加载插件后自动调用
// 从 HookRegistration.Extra 中读取插件配置
func Init(reg *hookers.HookRegistration) error {
	if reg.Extra == nil {
		return fmt.Errorf("extra 配置为空")
	}

	cfg := &pluginConfig{}

	if v, ok := reg.Extra["base_url"].(string); ok {
		cfg.BaseUrl = v
	}
	if v, ok := reg.Extra["tenant_id"].(string); ok {
		cfg.TenantId = v
	}
	if v, ok := reg.Extra["component_id"].(string); ok {
		cfg.ComponentId = v
	}
	if v, ok := reg.Extra["private_key"].(string); ok {
		cfg.PrivateKey = v
	}

	// 验证必填配置
	if cfg.BaseUrl == "" {
		return fmt.Errorf("base_url 未配置")
	}
	if cfg.TenantId == "" {
		return fmt.Errorf("tenant_id 未配置")
	}

	config = cfg
	return nil
}

// HandleHook 插件入口函数
// 由 GoPluginHooker 通过 plugin.Lookup("HandleHook") 调用
// 签名必须匹配：func(string, interface{}) (*hookers.HookResponse, error)
func HandleHook(triggerType string, data interface{}) (*hookers.HookResponse, error) {
	if config == nil {
		return hookerErrorResponse("插件未初始化，请确保 Init 函数已正确调用"), nil
	}

	switch triggerType {
	case string(hookers.HookTriggerBeforeSessionMessage):
		return handleBeforeSessionMessage(data)
	case string(hookers.HookTriggerAfterSessionMessage):
		return handleAfterSessionMessage(data)
	default:
		// 其他触发点不处理
		return nil, nil
	}
}

// handleBeforeSessionMessage 处理 SessionMessage 运行前钩子
// 1. 记录当前会话的 token 用量到缓存
// 2. 调用租户平台检查余额，余额不足则返回错误拦截执行
func handleBeforeSessionMessage(data interface{}) (*hookers.HookResponse, error) {
	ctx, err := extractUserSessionContext(data)
	if err != nil {
		return hookerErrorResponse(fmt.Sprintf("解析上下文失败: %v", err)), nil
	}

	totalTokens := extractTotalTokens(data)

	// 记录 before 时的 token 用量到缓存
	sessionCache.Lock()
	sessionCache.data[ctx.SessionId] = &cachedSession{
		BeforeTokens: totalTokens,
		TenantId:     config.TenantId,
		RecordedAt:   time.Now(),
	}
	sessionCache.Unlock()

	// 检查租户余额
	balance, err := getBalance(config.BaseUrl, config.TenantId)
	if err != nil {
		return hookerErrorResponse(fmt.Sprintf("查询余额失败: %v", err)), nil
	}

	if balance <= 0 {
		return hookerErrorResponse("余额不足，无法继续对话"), nil
	}

	return nil, nil
}

// handleAfterSessionMessage 处理 SessionMessage 运行后钩子
// 1. 从缓存获取 before 时记录的 token 用量
// 2. 计算本轮消耗量（当前总量 - before 时的量）
// 3. 调用 consume_usage 提交消耗
func handleAfterSessionMessage(data interface{}) (*hookers.HookResponse, error) {
	ctx, err := extractUserSessionContext(data)
	if err != nil {
		return hookerErrorResponse(fmt.Sprintf("解析上下文失败: %v", err)), nil
	}

	// 从缓存获取 before 时的记录
	sessionCache.RLock()
	cached, exists := sessionCache.data[ctx.SessionId]
	sessionCache.RUnlock()

	if !exists {
		// 缓存中没有记录，跳过消耗提交
		return nil, nil
	}

	// 使用完毕，删除缓存
	sessionCache.Lock()
	delete(sessionCache.data, ctx.SessionId)
	sessionCache.Unlock()

	totalTokens := extractTotalTokens(data)

	// 计算本轮消耗量
	consumedTokens := totalTokens - cached.BeforeTokens
	if consumedTokens <= 0 {
		// 没有消耗，跳过
		return nil, nil
	}

	// 提交用量消耗到租户平台
	err = consumeUsage(config.BaseUrl, config.TenantId, config.ComponentId, config.PrivateKey)
	if err != nil {
		// 消耗提交失败仅记录，不影响主流程
		return hookerErrorResponse(fmt.Sprintf("提交用量消耗失败: %v", err)), nil
	}

	return nil, nil
}

// extractUserSessionContext 从 data 中提取 UserSessionContext
// data 实际类型为 *hookers.UserSessionContext，通过 JSON 序列化/反序列化安全提取
func extractUserSessionContext(data interface{}) (*hookers.UserSessionContext, error) {
	jsonBytes, err := json.Marshal(data)
	if err != nil {
		return nil, fmt.Errorf("序列化上下文失败: %w", err)
	}

	var ctx hookers.UserSessionContext
	if err := json.Unmarshal(jsonBytes, &ctx); err != nil {
		return nil, fmt.Errorf("反序列化上下文失败: %w", err)
	}

	return &ctx, nil
}

// extractTotalTokens 从 data 中安全提取 TotalTokens
// 通过 JSON 中间层提取，避免插件与宿主之间的类型版本不一致问题
func extractTotalTokens(data interface{}) int {
	jsonBytes, err := json.Marshal(data)
	if err != nil {
		return 0
	}

	// 先尝试作为嵌套对象解析（tokensUsage.totalTokens）
	var withStruct struct {
		TokensUsage struct {
			TotalTokens int `json:"totalTokens"`
		} `json:"tokensUsage"`
	}
	if err := json.Unmarshal(jsonBytes, &withStruct); err == nil && withStruct.TokensUsage.TotalTokens > 0 {
		return withStruct.TokensUsage.TotalTokens
	}

	// 再尝试作为整数解析（tokensUsage 本身就是 int）
	var withInt struct {
		TokensUsage int `json:"tokensUsage"`
	}
	if err := json.Unmarshal(jsonBytes, &withInt); err == nil && withInt.TokensUsage > 0 {
		return withInt.TokensUsage
	}

	return 0
}

// getBalance 查询租户余额
// GET {base_url}/tenant/balance?tenantId={tenantId}
func getBalance(baseUrl, tenantId string) (float64, error) {
	url := fmt.Sprintf("%s/tenant/balance?tenantId=%s", baseUrl, tenantId)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return 0, fmt.Errorf("创建请求失败: %w", err)
	}

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return 0, fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return 0, fmt.Errorf("读取响应失败: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("HTTP 状态码 %d: %s", resp.StatusCode, string(body))
	}

	var balanceResp tenantBalanceResp
	if err := json.Unmarshal(body, &balanceResp); err != nil {
		return 0, fmt.Errorf("解析响应失败: %w", err)
	}

	if !balanceResp.Success {
		return 0, fmt.Errorf("查询余额失败: %s", balanceResp.Error)
	}

	return balanceResp.Data.Amount, nil
}

// consumeUsage 提交用量消耗到租户平台
// POST {base_url}/tenant/consume
// 请求体包含 tenantId、componentId、timestamp 和 RSA 签名
func consumeUsage(baseUrl, tenantId, componentId, privateKey string) error {
	// 获取当前时间戳（毫秒）
	timestamp := time.Now().UnixMilli()

	// 使用 RSA-SHA256 对时间戳签名
	signature, err := signRSASHA256(fmt.Sprintf("%d", timestamp), privateKey)
	if err != nil {
		return fmt.Errorf("签名失败: %w", err)
	}

	// 构建请求体
	reqBody := consumeUsageReq{
		TenantId:    tenantId,
		ComponentId: componentId,
		Timestamp:   timestamp,
		Sk:          signature,
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		return fmt.Errorf("序列化请求失败: %w", err)
	}

	url := fmt.Sprintf("%s/tenant/consume", baseUrl)
	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonData))
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return fmt.Errorf("读取响应失败: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("HTTP 状态码 %d: %s", resp.StatusCode, string(body))
	}

	var consumeResp consumeUsageResp
	if err := json.Unmarshal(body, &consumeResp); err != nil {
		return fmt.Errorf("解析响应失败: %w", err)
	}

	if !consumeResp.Success {
		return fmt.Errorf("消耗失败: %s", consumeResp.Error)
	}

	return nil
}

// signRSASHA256 使用 RSA-SHA256 对数据签名
// 私钥为 PEM 格式，返回 Base64 编码的签名
func signRSASHA256(data, privateKeyPEM string) (string, error) {
	// 解析 PEM 格式的私钥
	block, _ := pem.Decode([]byte(privateKeyPEM))
	if block == nil {
		return "", fmt.Errorf("无法解析 PEM 块")
	}

	privateKey, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		// 尝试 PKCS1 格式
		privateKey, err = x509.ParsePKCS1PrivateKey(block.Bytes)
		if err != nil {
			return "", fmt.Errorf("解析私钥失败: %w", err)
		}
	}

	// 计算 SHA-256 哈希
	hash := sha256.Sum256([]byte(data))

	// RSA-SHA256 签名
	rsaKey, ok := privateKey.(*rsa.PrivateKey)
	if !ok {
		return "", fmt.Errorf("不是 RSA 私钥")
	}

	signature, err := rsa.SignPKCS1v15(rand.Reader, rsaKey, crypto.SHA256, hash[:])
	if err != nil {
		return "", fmt.Errorf("签名失败: %w", err)
	}

	return base64.StdEncoding.EncodeToString(signature), nil
}

// hookerErrorResponse 构建钩子错误响应
// 用于 before 类型钩子拦截执行
func hookerErrorResponse(errMsg string) *hookers.HookResponse {
	return &hookers.HookResponse{
		Error: errMsg,
	}
}
