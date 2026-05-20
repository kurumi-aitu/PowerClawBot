package services

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

// TokenBlacklist Token 黑名单服务
// 用于实现单点登录（SSO），确保同一用户只能有一个有效的登录会话
type TokenBlacklist struct {
	// 存储每个用户当前有效的 tokenId (userId -> tokenId)
	validTokens map[string]string
	// token 文件存储目录
	tokensDir string
	// token 文件完整路径
	tokensFilePath string
	// 互斥锁
	mu sync.RWMutex
	// 是否已初始化
	initialized bool
}

// NewTokenBlacklist 创建 Token 黑名单实例
func NewTokenBlacklist() *TokenBlacklist {
	return &TokenBlacklist{
		validTokens: make(map[string]string),
	}
}

// Initialize 初始化持久化目录并加载已有数据
func (tb *TokenBlacklist) Initialize(rootDir string) error {
	if tb.initialized {
		return nil
	}

	tb.tokensDir = filepath.Join(rootDir, "tokens")
	tb.tokensFilePath = filepath.Join(tb.tokensDir, "tokens.json")
	tb.initialized = true

	return tb.loadFromFile()
}

// loadFromFile 从磁盘加载已持久化的 token 数据
func (tb *TokenBlacklist) loadFromFile() error {
	// 确保目录存在
	if err := os.MkdirAll(tb.tokensDir, 0755); err != nil {
		return err
	}

	// 检查文件是否存在
	if _, err := os.Stat(tb.tokensFilePath); os.IsNotExist(err) {
		return tb.saveToFile()
	}

	data, err := os.ReadFile(tb.tokensFilePath)
	if err != nil {
		return err
	}

	var parsed map[string]string
	if err := json.Unmarshal(data, &parsed); err != nil {
		return err
	}

	tb.mu.Lock()
	tb.validTokens = parsed
	tb.mu.Unlock()

	return nil
}

// saveToFile 将当前有效 token 数据持久化到磁盘
func (tb *TokenBlacklist) saveToFile() error {
	if tb.tokensFilePath == "" {
		return nil
	}

	tb.mu.RLock()
	data, err := json.MarshalIndent(tb.validTokens, "", "  ")
	tb.mu.RUnlock()

	if err != nil {
		return err
	}

	return os.WriteFile(tb.tokensFilePath, data, 0644)
}

// RegisterToken 注册新的 token，同时使该用户的旧 token 失效
func (tb *TokenBlacklist) RegisterToken(userId, tokenId string) {
	tb.mu.Lock()
	tb.validTokens[userId] = tokenId
	tb.mu.Unlock()

	// 异步保存到文件
	go tb.saveToFile()
}

// IsTokenValid 检查 token 是否有效
func (tb *TokenBlacklist) IsTokenValid(userId, tokenId string) bool {
	tb.mu.RLock()
	defer tb.mu.RUnlock()

	validTokenId, exists := tb.validTokens[userId]
	return exists && validTokenId == tokenId
}

// RevokeAllTokens 撤销用户的所有 token
func (tb *TokenBlacklist) RevokeAllTokens(userId string) {
	tb.mu.Lock()
	delete(tb.validTokens, userId)
	tb.mu.Unlock()

	go tb.saveToFile()
}

// GetActiveTokenCount 获取当前有效 token 的数量
func (tb *TokenBlacklist) GetActiveTokenCount() int {
	tb.mu.RLock()
	defer tb.mu.RUnlock()
	return len(tb.validTokens)
}
