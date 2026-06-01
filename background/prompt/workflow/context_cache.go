package workflow

import (
	"sync"
	"time"
)

// cachedContext 缓存的上下文数据结构
type cachedContext struct {
	Context        interface{}
	Username       string
	LastAccessTime time.Time
}

// ContextCache 上下文缓存类，使用 LRU 策略缓存工作流上下文
type ContextCache struct {
	cache          map[string]*cachedContext
	order          []string
	maxSize        int
	ttl            time.Duration
	userSessionMap map[string]map[string]bool
	mu             sync.RWMutex
}

// NewContextCache 创建上下文缓存
func NewContextCache(maxSize int, ttl time.Duration) *ContextCache {
	if maxSize <= 0 {
		maxSize = 100
	}
	if ttl <= 0 {
		ttl = 30 * time.Minute
	}
	return &ContextCache{
		cache:          make(map[string]*cachedContext),
		order:          make([]string, 0, maxSize),
		maxSize:        maxSize,
		ttl:            ttl,
		userSessionMap: make(map[string]map[string]bool),
	}
}

// Get 获取缓存的上下文
func (c *ContextCache) Get(sessionId string) interface{} {
	c.mu.Lock()
	defer c.mu.Unlock()

	cached, exists := c.cache[sessionId]
	if !exists {
		return nil
	}

	// 检查是否过期
	if time.Since(cached.LastAccessTime) > c.ttl {
		c.removeEntry(sessionId)
		return nil
	}

	cached.LastAccessTime = time.Now()
	return cached.Context
}

// Set 设置缓存
func (c *ContextCache) Set(sessionId string, context interface{}, username string) {
	c.mu.Lock()
	defer c.mu.Unlock()

	// 如果已存在，先删除
	if _, exists := c.cache[sessionId]; exists {
		c.removeEntry(sessionId)
	}

	// 如果缓存已满，删除最旧的条目
	for len(c.cache) >= c.maxSize && len(c.order) > 0 {
		oldest := c.order[0]
		c.removeEntry(oldest)
	}

	cached := &cachedContext{
		Context:        context,
		Username:       username,
		LastAccessTime: time.Now(),
	}

	c.cache[sessionId] = cached
	c.order = append(c.order, sessionId)

	// 更新用户到会话的映射
	if _, exists := c.userSessionMap[username]; !exists {
		c.userSessionMap[username] = make(map[string]bool)
	}
	c.userSessionMap[username][sessionId] = true
}

// Delete 删除缓存
func (c *ContextCache) Delete(sessionId string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.removeEntry(sessionId)
}

// GetUserSessions 获取用户的所有会话 ID
func (c *ContextCache) GetUserSessions(username string) map[string]bool {
	c.mu.RLock()
	defer c.mu.RUnlock()
	sessions, exists := c.userSessionMap[username]
	if !exists {
		return nil
	}
	result := make(map[string]bool, len(sessions))
	for k, v := range sessions {
		result[k] = v
	}
	return result
}

// Clear 清空所有缓存
func (c *ContextCache) Clear() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.cache = make(map[string]*cachedContext)
	c.order = make([]string, 0, c.maxSize)
	c.userSessionMap = make(map[string]map[string]bool)
}

// GetStats 获取缓存统计信息
func (c *ContextCache) GetStats() (size int, maxSize int, userCount int) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return len(c.cache), c.maxSize, len(c.userSessionMap)
}

// removeEntry 删除缓存条目（需要持有锁）
func (c *ContextCache) removeEntry(sessionId string) {
	cached, exists := c.cache[sessionId]
	if !exists {
		return
	}

	delete(c.cache, sessionId)

	// 从 order 中删除
	for i, id := range c.order {
		if id == sessionId {
			c.order = append(c.order[:i], c.order[i+1:]...)
			break
		}
	}

	// 从用户映射中删除
	if sessions, ok := c.userSessionMap[cached.Username]; ok {
		delete(sessions, sessionId)
		if len(sessions) == 0 {
			delete(c.userSessionMap, cached.Username)
		}
	}
}
