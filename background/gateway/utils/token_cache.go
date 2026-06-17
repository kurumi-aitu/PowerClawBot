package utils

import (
	"sync"
	"time"

	"power-claw-bot/common/interfaces"
)

// tokenCacheEntry 缓存条目
type tokenCacheEntry struct {
	User      interfaces.IUser
	Token     string
	CreatedAt time.Time
}

// TokenCache 带过期时间的 Token 缓存管理器
type TokenCache struct {
	mu       sync.RWMutex
	cache    map[string]*tokenCacheEntry
	ttl      time.Duration
	stopChan chan struct{}
}

// 全局 Token 缓存实例
var globalTokenCache *TokenCache

func init() {
	// 默认过期时间 10 分钟
	globalTokenCache = NewTokenCache(10 * time.Minute)
}

// NewTokenCache 创建 Token 缓存实例
func NewTokenCache(ttl time.Duration) *TokenCache {
	tc := &TokenCache{
		cache:    make(map[string]*tokenCacheEntry),
		ttl:      ttl,
		stopChan: make(chan struct{}),
	}
	// 启动过期检查协程
	go tc.cleanup()
	return tc
}

// GetTokenCache 获取全局 Token 缓存实例
func GetTokenCache() *TokenCache {
	return globalTokenCache
}

// Set 设置缓存
func (tc *TokenCache) Set(token string, user interfaces.IUser) {
	tc.mu.Lock()
	defer tc.mu.Unlock()
	tc.cache[token] = &tokenCacheEntry{
		User:      user,
		Token:     token,
		CreatedAt: time.Now(),
	}
}

// Refresh 刷新缓存过期时间，保留原有用户信息
func (tc *TokenCache) Refresh(token string) {
	tc.mu.Lock()
	defer tc.mu.Unlock()
	if entry, exists := tc.cache[token]; exists {
		entry.CreatedAt = time.Now()
	}
}

// Get 获取缓存，如果已过期则尝试通过租户认证刷新过期时间
func (tc *TokenCache) Get(token string) (interfaces.IUser, bool) {
	tc.mu.RLock()
	entry, exists := tc.cache[token]
	tc.mu.RUnlock()

	if !exists {
		return interfaces.IUser{}, false
	}

	// 未过期，直接返回
	if time.Since(entry.CreatedAt) <= tc.ttl {
		return entry.User, true
	}

	// 已过期，尝试通过租户认证钩子验证 token 是否仍然有效
	if TenantAuthFunc != nil {
		_, err := TenantAuthFunc(token)
		if err == nil {
			// 认证成功，刷新缓存过期时间，保留原有用户信息
			tc.Refresh(token)
			return entry.User, true
		}
		// 认证失败，删除缓存
		tc.Delete(token)
		return interfaces.IUser{}, false
	}

	// 无租户认证函数，直接删除过期缓存
	tc.Delete(token)
	return interfaces.IUser{}, false
}

// Delete 删除缓存
func (tc *TokenCache) Delete(token string) {
	tc.mu.Lock()
	defer tc.mu.Unlock()
	delete(tc.cache, token)
}

// cleanup 定期检查并刷新过期缓存
func (tc *TokenCache) cleanup() {
	ticker := time.NewTicker(1 * time.Minute)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			tc.refreshExpired()
		case <-tc.stopChan:
			return
		}
	}
}

// refreshExpired 检查并刷新过期的缓存条目
func (tc *TokenCache) refreshExpired() {
	tc.mu.RLock()
	// 收集过期的 token
	var expiredTokens []string
	now := time.Now()
	for token, entry := range tc.cache {
		if now.Sub(entry.CreatedAt) > tc.ttl {
			expiredTokens = append(expiredTokens, token)
		}
	}
	tc.mu.RUnlock()

	if len(expiredTokens) == 0 {
		return
	}

	// 尝试通过租户认证刷新过期缓存
	for _, token := range expiredTokens {
		if TenantAuthFunc != nil {
			_, err := TenantAuthFunc(token)
			if err == nil {
				// 认证成功，刷新缓存过期时间，保留原有用户信息
				tc.Refresh(token)
				continue
			}
		}
		// 认证失败或无认证函数，删除缓存
		tc.Delete(token)
	}
}

// Stop 停止缓存清理协程
func (tc *TokenCache) Stop() {
	close(tc.stopChan)
}
