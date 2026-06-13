package main

import (
	"bytes"
	"context"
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
	"net/url"
	"sync"
	"time"

	hookproto "power-claw-bot/hookers/proto"
)

// HookServiceImpl gRPC 钩子服务实现
type HookServiceImpl struct {
	config     *Config
	httpClient *http.Client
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
	// RecordedAt 记录时间
	RecordedAt time.Time
}

// 缓存过期时间
const sessionCacheTTL = 30 * time.Minute

// 缓存清理间隔
const cacheCleanupInterval = 5 * time.Minute

func init() {
	// 启动定期清理过期缓存的 goroutine
	go func() {
		ticker := time.NewTicker(cacheCleanupInterval)
		defer ticker.Stop()
		for range ticker.C {
			cleanupExpiredSessions()
		}
	}()
}

// cleanupExpiredSessions 清理过期的会话缓存
func cleanupExpiredSessions() {
	sessionCache.Lock()
	defer sessionCache.Unlock()

	now := time.Now()
	for id, session := range sessionCache.data {
		if now.Sub(session.RecordedAt) > sessionCacheTTL {
			delete(sessionCache.data, id)
			logger.Debug("[cleanupExpiredSessions] 清理过期缓存: sessionId=%s", id)
		}
	}
}

// checkTenantUser 检查用户是否是租户用户，并验证 TenantId
// 返回值：
//   - isTenant: 是否是租户用户
//   - error: 如果是租户但缺少 TenantId 则返回错误，否则返回 nil
func checkTenantUser(user hookproto.User, methodName string) (bool, error) {
	if user.Role != "tenant" {
		logger.Debug("[%s] 非租户用户，跳过处理: userId=%s, username=%s, role=%s", methodName, user.Id, user.Username, user.Role)
		return false, nil
	}

	logger.Debug("[%s] 租户用户: userId=%s, username=%s, tenantId=%s", methodName, user.Id, user.Username, user.TenantId)

	if user.TenantId == "" {
		logger.Error("[%s] 租户用户缺少 TenantId: userId=%s, username=%s", methodName, user.Id, user.Username)
		return true, fmt.Errorf("租户用户缺少 TenantId")
	}

	return true, nil
}

// NewHookServiceImpl 创建服务实例
func NewHookServiceImpl(cfg *Config) *HookServiceImpl {
	return &HookServiceImpl{
		config: cfg,
		httpClient: &http.Client{
			Timeout: 10 * time.Second,
		},
	}
}

// BeforeSessionMessage SessionMessage 运行前钩子
// 1. 记录当前 token 用量到缓存
// 2. 检查租户余额，余额不足则拦截
func (s *HookServiceImpl) BeforeSessionMessage(ctx context.Context, req *hookproto.UserSessionContext) (*hookproto.HookResponse, error) {
	logger.Debug("[BeforeSessionMessage] 开始处理: sessionId=%s, tokensUsage=%d", req.SessionId, req.TokensUsage)

	// 检查用户是否是租户
	isTenant, err := checkTenantUser(req.User, "BeforeSessionMessage")
	if !isTenant {
		return &hookproto.HookResponse{}, nil
	}
	if err != nil {
		return &hookproto.HookResponse{Error: err.Error()}, nil
	}

	// 记录 before 时的 token 用量
	sessionCache.Lock()
	sessionCache.data[req.SessionId] = &cachedSession{
		BeforeTokens: req.TokensUsage,
		RecordedAt:   time.Now(),
	}
	sessionCache.Unlock()
	logger.Debug("[BeforeSessionMessage] 已记录 token 用量: sessionId=%s, beforeTokens=%d", req.SessionId, req.TokensUsage)

	// 检查租户余额
	logger.Debug("[BeforeSessionMessage] 查询租户余额: tenantId=%s", req.User.TenantId)
	balance, err := getBalance(s.httpClient, s.config.BaseUrl, s.config.PlatformId, req.User.TenantId, s.config.SecretKey)
	if err != nil {
		logger.Error("[BeforeSessionMessage] 查询余额失败: %v", err)
		return &hookproto.HookResponse{
			Error: fmt.Sprintf("查询余额失败: %v", err),
		}, nil
	}

	logger.Debug("[BeforeSessionMessage] 当前余额: %.2f", balance)
	if balance <= 0 {
		logger.Warn("[BeforeSessionMessage] 余额不足，拦截请求: sessionId=%s", req.SessionId)
		return &hookproto.HookResponse{
			Error: "余额不足，无法继续对话",
		}, nil
	}

	logger.Debug("[BeforeSessionMessage] 处理完成: sessionId=%s", req.SessionId)
	return &hookproto.HookResponse{}, nil
}

// AfterSessionMessage SessionMessage 运行后钩子
// 1. 从缓存获取 before 时的 token 用量
// 2. 计算消耗量并提交到租户平台
func (s *HookServiceImpl) AfterSessionMessage(ctx context.Context, req *hookproto.UserSessionContext) (*hookproto.HookResponse, error) {
	logger.Debug("[AfterSessionMessage] 开始处理: sessionId=%s, tokensUsage=%d", req.SessionId, req.TokensUsage)

	// 检查用户是否是租户
	isTenant, err := checkTenantUser(req.User, "AfterSessionMessage")
	if !isTenant {
		return &hookproto.HookResponse{}, nil
	}
	if err != nil {
		return &hookproto.HookResponse{Error: err.Error()}, nil
	}

	// 从缓存获取 before 时的记录
	sessionCache.RLock()
	cached, exists := sessionCache.data[req.SessionId]
	sessionCache.RUnlock()

	if !exists {
		logger.Warn("[AfterSessionMessage] 未找到缓存记录: sessionId=%s", req.SessionId)
		return &hookproto.HookResponse{}, nil
	}

	// 确保函数结束时清理缓存
	defer func() {
		sessionCache.Lock()
		delete(sessionCache.data, req.SessionId)
		sessionCache.Unlock()
		logger.Debug("[AfterSessionMessage] 已清理缓存: sessionId=%s", req.SessionId)
	}()

	// 计算消耗量
	consumedTokens := req.TokensUsage - cached.BeforeTokens
	if consumedTokens <= 0 {
		logger.Debug("[AfterSessionMessage] 无消耗: sessionId=%s, consumedTokens=%d", req.SessionId, consumedTokens)
		return &hookproto.HookResponse{}, nil
	}

	logger.Debug("[AfterSessionMessage] 计算消耗: sessionId=%s, beforeTokens=%d, afterTokens=%d, consumed=%d",
		req.SessionId, cached.BeforeTokens, req.TokensUsage, consumedTokens)

	// 提交消耗（consumedTokens 作为金额）
	logger.Debug("[AfterSessionMessage] 提交用量消耗: tenantId=%s, amount=%.0f", req.User.TenantId, float64(consumedTokens))
	err = consumeUsage(s.httpClient, s.config.BaseUrl, s.config.PlatformId, req.User.TenantId, s.config.SecretKey, float64(consumedTokens), "api_call", req.SessionId, req.Title)
	if err != nil {
		logger.Error("[AfterSessionMessage] 提交用量消耗失败: %v", err)
		return &hookproto.HookResponse{
			Error: fmt.Sprintf("提交用量消耗失败: %v", err),
		}, nil
	}

	logger.Info("[AfterSessionMessage] 用量消耗提交成功: sessionId=%s, consumed=%d", req.SessionId, consumedTokens)
	return &hookproto.HookResponse{}, nil
}

// BeforeTool 工具调用前钩子（不处理，直接放行）
func (s *HookServiceImpl) BeforeTool(ctx context.Context, req *hookproto.HookToolCallContext) (*hookproto.HookResponse, error) {
	logger.Debug("[BeforeTool] 工具调用: toolName=%s", req.ToolName)
	return &hookproto.HookResponse{}, nil
}

// AfterTool 工具调用后钩子（不处理，直接放行）
func (s *HookServiceImpl) AfterTool(ctx context.Context, req *hookproto.HookToolCallContext) (*hookproto.HookResponse, error) {
	logger.Debug("[AfterTool] 工具调用完成: toolName=%s", req.ToolName)
	return &hookproto.HookResponse{}, nil
}

// ---------- 租户平台 API ----------

// tenantBalanceResp 租户余额响应（加密格式）
type tenantBalanceResp struct {
	Code    int             `json:"code"`
	Success bool            `json:"success"`
	Data    json.RawMessage `json:"data"` // 公钥加密的密文（Base64）或空对象
	Msg     string          `json:"msg,omitempty"`
}

// balanceData 解密后的余额数据
type balanceData struct {
	TenantId    string  `json:"tenantId"`
	AccountType int     `json:"accountType"`
	Balance     float64 `json:"balance"`
	UpdateTime  string  `json:"updateTime"`
}

// consumeUsageReq 用量消耗请求
type consumeUsageReq struct {
	Amount       float64 `json:"amount"`
	BizType      string  `json:"bizType"`
	Remark       string  `json:"remark,omitempty"`
	SessionId    string  `json:"sessionId"`
	SessionTitle string  `json:"sessionTitle"`
}

// apiResponse 通用 API 响应结构
type apiResponse struct {
	Code    int    `json:"code"`
	Success bool   `json:"success"`
	Data    string `json:"data"`
	Msg     string `json:"msg,omitempty"`
}

// processApiResponse 处理 API 响应：检查状态码、解密 data 字段
// 返回解密后的 map 数据
func processApiResponse(body []byte, secretKey string) (map[string]interface{}, error) {
	var resp apiResponse
	if err := json.Unmarshal(body, &resp); err != nil {
		logger.Error("[processApiResponse] 解析响应失败，原始 body: %s, 错误: %v", string(body), err)
		return nil, fmt.Errorf("解析响应失败: %w", err)
	}

	// 检查状态码
	if resp.Code != 200 {
		return nil, fmt.Errorf("请求失败: %s", resp.Msg)
	}

	// 如果 data 为空对象，返回空 map
	if string(resp.Data) == "{}" || string(resp.Data) == "null" {
		return make(map[string]interface{}), nil
	}

	// 解密
	decryptedData, err := decryptRSA(resp.Data, secretKey)
	if err != nil {
		return nil, fmt.Errorf("解密数据失败: %w", err)
	}

	// 反序列化到 map
	var result map[string]interface{}
	if err := json.Unmarshal(decryptedData, &result); err != nil {
		return nil, fmt.Errorf("解析解密数据失败: %w", err)
	}

	return result, nil
}

// getBalance 查询租户余额
func getBalance(client *http.Client, baseUrl, platformId, tenantId, secretKey string) (float64, error) {
	timestamp := fmt.Sprint(time.Now().UnixMilli())

	// 使用 RSA 私钥对 timestamp 签名
	signature, err := signRSASHA256(timestamp, secretKey)
	if err != nil {
		return 0, fmt.Errorf("签名失败: %w", err)
	}

	// 构建请求 URL（签名需要 URL 编码）
	url := fmt.Sprintf("%s/feign/client/token/usage?timestamp=%s&sign=%s", baseUrl, timestamp, url.QueryEscape(signature))

	logger.Debug("[getBalance] 请求 URL: %s", url)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return 0, fmt.Errorf("创建请求失败: %w", err)
	}

	// 添加必要的 Header
	req.Header.Set("Platform-Id", platformId)
	req.Header.Set("Tenant-Id", tenantId)

	resp, err := client.Do(req)
	if err != nil {
		return 0, fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return 0, fmt.Errorf("读取响应失败: %w", err)
	}

	logger.Debug("[getBalance] 响应状态码: %d, body 长度: %d", resp.StatusCode, len(body))

	if resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("HTTP 状态码 %d: %s", resp.StatusCode, string(body))
	}

	// 使用通用响应处理函数
	data, err := processApiResponse(body, secretKey)
	if err != nil {
		logger.Error("[getBalance] 查询余额失败，原始响应: %s, 参数: baseUrl=%s, platformId=%s, tenantId=%s", string(body), baseUrl, platformId, tenantId)
		return 0, fmt.Errorf("查询余额失败: %w", err)
	}

	// 提取 balance 字段
	balance, ok := data["balance"].(float64)
	if !ok {
		return 0, fmt.Errorf("余额字段格式错误")
	}

	return balance, nil
}

// consumeUsage 提交用量消耗到租户平台
func consumeUsage(client *http.Client, baseUrl, platformId, tenantId, secretKey string, amount float64, bizType, sessionId, sessionTitle string) error {
	timestamp := fmt.Sprint(time.Now().UnixMilli())

	// 使用 RSA 私钥对 timestamp 签名
	signature, err := signRSASHA256(timestamp, secretKey)
	if err != nil {
		return fmt.Errorf("签名失败: %w", err)
	}

	// 构建请求 URL（签名需要 URL 编码）
	reqUrl := fmt.Sprintf("%s/feign/client/token/consume?timestamp=%s&sign=%s", baseUrl, timestamp, url.QueryEscape(signature))

	logger.Debug("[consumeUsage] 请求 URL: %s", reqUrl)

	// 构建请求体
	reqBody := consumeUsageReq{
		Amount:       amount,
		BizType:      bizType,
		Remark:       "token 消耗",
		SessionId:    sessionId,
		SessionTitle: sessionTitle,
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		return fmt.Errorf("序列化请求失败: %w", err)
	}

	logger.Debug("[consumeUsage] 请求体: %s", string(jsonData))

	req, err := http.NewRequest("POST", reqUrl, bytes.NewBuffer(jsonData))
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}

	// 添加必要的 Header
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Platform-Id", platformId)
	req.Header.Set("Tenant-Id", tenantId)

	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return fmt.Errorf("读取响应失败: %w", err)
	}

	logger.Debug("[consumeUsage] 响应状态码: %d, body 长度: %d", resp.StatusCode, len(body))

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("HTTP 状态码 %d: %s", resp.StatusCode, string(body))
	}

	// 使用通用响应处理函数
	_, err = processApiResponse(body, secretKey)
	if err != nil {
		logger.Error("[consumeUsage] 提交用量消耗失败，原始响应: %s, 参数: baseUrl=%s, platformId=%s, tenantId=%s, amount=%.0f, bizType=%s, sessionId=%s, sessionTitle=%s", string(body), baseUrl, platformId, tenantId, amount, bizType, sessionId, sessionTitle)
		return fmt.Errorf("提交用量消耗失败: %w", err)
	}

	return nil
}

// signRSASHA256 使用 RSA-SHA256 对数据签名
func signRSASHA256(data, privateKeyPEM string) (string, error) {
	block, _ := pem.Decode([]byte(privateKeyPEM))
	if block == nil {
		return "", fmt.Errorf("无法解析 PEM 块")
	}

	privateKey, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		privateKey, err = x509.ParsePKCS1PrivateKey(block.Bytes)
		if err != nil {
			return "", fmt.Errorf("解析私钥失败: %w", err)
		}
	}

	hash := sha256.Sum256([]byte(data))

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

// decryptRSA 使用 RSA 私钥解密数据（Base64 编码的密文）
func decryptRSA(ciphertextBase64, privateKeyPEM string) ([]byte, error) {
	// 解码 Base64 密文
	ciphertext, err := base64.StdEncoding.DecodeString(ciphertextBase64)
	if err != nil {
		return nil, fmt.Errorf("Base64 解码失败: %w", err)
	}

	// 解析私钥
	block, _ := pem.Decode([]byte(privateKeyPEM))
	if block == nil {
		return nil, fmt.Errorf("无法解析 PEM 块")
	}

	privateKey, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		privateKey, err = x509.ParsePKCS1PrivateKey(block.Bytes)
		if err != nil {
			return nil, fmt.Errorf("解析私钥失败: %w", err)
		}
	}

	rsaKey, ok := privateKey.(*rsa.PrivateKey)
	if !ok {
		return nil, fmt.Errorf("不是 RSA 私钥")
	}

	// RSA 解密
	plaintext, err := rsa.DecryptPKCS1v15(rand.Reader, rsaKey, ciphertext)
	if err != nil {
		return nil, fmt.Errorf("RSA 解密失败: %w", err)
	}

	return plaintext, nil
}
