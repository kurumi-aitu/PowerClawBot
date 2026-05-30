package rag

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"power-claw-bot/common/config"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"sync"
	"time"

	"github.com/firasdarwish/ore"
)

// AuthType 认证类型
type AuthType string

const (
	// AuthTypeToken 使用 Bearer Token 认证
	AuthTypeToken AuthType = "token"
	// AuthTypeApiKey 使用 API Key 认证
	AuthTypeApiKey AuthType = "apikey"
)

// tokenCache 用户 token 缓存
type tokenCache struct {
	token  string
	apiKey string
}

// loginLock 用于防止同一用户并发登录的锁
type loginLock struct {
	ch chan struct{}
}

// KnowledgeManager 知识库管理器，实现 IKnowledgeManager 接口
type KnowledgeManager struct {
	config      interfaces.IPowerClawConfig
	logger      interfaces.ILogger
	ragConfig   config.PowerClawRagServer
	tokenCache  map[string]*tokenCache
	cacheMu     sync.RWMutex
	loginLocks  map[string]*loginLock
	loginMu     sync.Mutex
}

// NewKnowledgeManager 创建知识库管理器
func NewKnowledgeManager() *KnowledgeManager {
	cfg := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	ragConfig := cfg.GetKnowledgeRagConfig().PowerClawRagServer

	return &KnowledgeManager{
		config:     cfg,
		logger:     logger,
		ragConfig:  ragConfig,
		tokenCache: make(map[string]*tokenCache),
		loginLocks: make(map[string]*loginLock),
	}
}

// loginAs 使用管理员身份代理登录指定用户
func (m *KnowledgeManager) loginAs(username string) (*tokenCache, error) {
	// 构建请求体
	reqBody := map[string]string{
		"target_username": username,
	}

	// 如果配置了管理员账号密码，使用账号密码认证
	if m.ragConfig.AdminUsername != "" && m.ragConfig.AdminPassword != "" {
		reqBody["admin_username"] = m.ragConfig.AdminUsername
		reqBody["admin_password"] = m.ragConfig.AdminPassword
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %v", err)
	}

	url := fmt.Sprintf("%s/admin/login_as", m.ragConfig.RagServerUrl)
	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonData))
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %v", err)
	}

	req.Header.Set("Content-Type", "application/json")

	// 如果配置了管理员 API Key 或 Token，使用它们进行认证
	if m.ragConfig.AdminApiKey != "" {
		req.Header.Set("X-API-Key", m.ragConfig.AdminApiKey)
	} else if m.ragConfig.AdminToken != "" {
		req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", m.ragConfig.AdminToken))
	}

	client := &http.Client{Timeout: 60 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求失败: %v", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %v", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("登录失败，状态码: %d, 响应: %s", resp.StatusCode, string(body))
	}

	var result struct {
		AccessToken string `json:"access_token"`
		ApiKey      string `json:"api_key"`
	}
	if err := json.Unmarshal(body, &result); err != nil {
		return nil, fmt.Errorf("解析响应失败: %v", err)
	}

	cache := &tokenCache{
		token:  result.AccessToken,
		apiKey: result.ApiKey,
	}

	// 缓存 token
	m.cacheMu.Lock()
	m.tokenCache[username] = cache
	m.cacheMu.Unlock()

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[KnowledgeManager] 用户 %s 登录成功", username))
	}

	return cache, nil
}

// getUserToken 获取用户 token，优先使用缓存，带并发保护
func (m *KnowledgeManager) getUserToken(username string) (*tokenCache, error) {
	// 先检查缓存
	m.cacheMu.RLock()
	if cache, ok := m.tokenCache[username]; ok {
		m.cacheMu.RUnlock()
		return cache, nil
	}
	m.cacheMu.RUnlock()

	// 获取用户级别的锁，防止同一用户并发登录
	m.loginMu.Lock()
	lock, ok := m.loginLocks[username]
	if !ok {
		lock = &loginLock{ch: make(chan struct{}, 1)}
		lock.ch <- struct{}{} // 初始化时放入一个 token，第一个获取的 goroutine 负责登录
		m.loginLocks[username] = lock
	}
	m.loginMu.Unlock()

	// 等待获取锁
	<-lock.ch

	// 获取锁后再次检查缓存（可能其他 goroutine 已经登录成功）
	m.cacheMu.RLock()
	if cache, ok := m.tokenCache[username]; ok {
		m.cacheMu.RUnlock()
		lock.ch <- struct{}{} // 释放锁
		return cache, nil
	}
	m.cacheMu.RUnlock()

	// 执行登录
	cache, err := m.loginAs(username)

	// 释放锁
	lock.ch <- struct{}{}

	return cache, err
}

// queryKnowledge 调用 LightRAG 查询接口
func (m *KnowledgeManager) queryKnowledge(cache *tokenCache, authType AuthType, query string, groupIds []string) (*interfaces.KnowledgeQueryResult, error) {
	reqBody := map[string]interface{}{
		"query":     query,
		"group_ids": groupIds,
		"mode":      "mix",
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %v", err)
	}

	url := fmt.Sprintf("%s/kb/query", m.ragConfig.RagServerUrl)
	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonData))
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %v", err)
	}

	req.Header.Set("Content-Type", "application/json")

	// 根据认证类型设置认证头
	switch authType {
	case AuthTypeToken:
		req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", cache.token))
	case AuthTypeApiKey:
		req.Header.Set("X-API-Key", cache.apiKey)
	default:
		return nil, fmt.Errorf("不支持的认证类型: %s", authType)
	}

	client := &http.Client{Timeout: 60 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求失败: %v", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %v", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("查询失败，状态码: %d, 响应: %s", resp.StatusCode, string(body))
	}

	var result struct {
		Response   string   `json:"response"`
		Sources    []string `json:"sources"`
		TokenUsage struct {
			Tokens       int `json:"tokens"`
			InputTokens  int `json:"inputTokens"`
			OutputTokens int `json:"outputTokens"`
		} `json:"tokenUsage"`
	}
	if err := json.Unmarshal(body, &result); err != nil {
		return nil, fmt.Errorf("解析响应失败: %v", err)
	}

	return &interfaces.KnowledgeQueryResult{
		Success: true,
		Content: result.Response,
		TokensUsage: config.TokensUsage{
			TotalTokens: result.TokenUsage.Tokens,
		},
	}, nil
}

// Query 查询知识库
func (m *KnowledgeManager) Query(query string, knowledgeIds []string, username string) (*interfaces.KnowledgeQueryResult, error) {
	if query == "" {
		return &interfaces.KnowledgeQueryResult{
			Success: true,
			Content: "",
		}, nil
	}

	if len(knowledgeIds) == 0 {
		return &interfaces.KnowledgeQueryResult{
			Success: true,
			Content: "",
		}, nil
	}

	// 获取用户 token
	cache, err := m.getUserToken(username)
	if err != nil {
		return nil, fmt.Errorf("获取用户 token 失败: %v", err)
	}

	// 确定认证类型
	authType := AuthTypeToken
	if cache.token == "" {
		authType = AuthTypeApiKey
	}

	return m.queryKnowledge(cache, authType, query, knowledgeIds)
}

// ListGroups 列出知识库组
func (m *KnowledgeManager) ListGroups(username string) (*interfaces.ListKnowledgeGroupsResult, error) {
	if username == "" {
		return nil, fmt.Errorf("用户名不能为空")
	}

	// 获取用户 token
	cache, err := m.getUserToken(username)
	if err != nil {
		return nil, fmt.Errorf("获取用户 token 失败: %v", err)
	}

	// 确定认证类型
	authType := AuthTypeToken
	if cache.token == "" {
		authType = AuthTypeApiKey
	}

	// 构建请求
	url := fmt.Sprintf("%s/kb/groups", m.ragConfig.RagServerUrl)
	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %v", err)
	}

	req.Header.Set("Content-Type", "application/json")

	// 根据认证类型设置认证头
	switch authType {
	case AuthTypeToken:
		req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", cache.token))
	case AuthTypeApiKey:
		req.Header.Set("X-API-Key", cache.apiKey)
	}

	client := &http.Client{Timeout: 60 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求失败: %v", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %v", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("获取知识库组失败，状态码: %d, 响应: %s", resp.StatusCode, string(body))
	}

	var result interfaces.ListKnowledgeGroupsResult
	if err := json.Unmarshal(body, &result); err != nil {
		return nil, fmt.Errorf("解析响应失败: %v", err)
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[KnowledgeManager] 用户 %s 获取知识库组列表成功，共 %d 个", username, result.Total))
	}

	return &result, nil
}

// Register 将 KnowledgeManager 注册为 ore 容器中的单例
func Register() {
	ore.RegisterFunc[interfaces.IKnowledgeManager](ore.Singleton, func(ctx context.Context) (interfaces.IKnowledgeManager, context.Context) {
		return NewKnowledgeManager(), ctx
	})
}
