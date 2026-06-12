package hookers

import (
	"fmt"
	"os"
	"path/filepath"
	"sync"

	"power-claw-bot/common/interfaces"
)

// TenantHookManager 租户钩子管理器（服务端）
// 负责加载租户钩子配置、管理租户钩子实例
// 实现 interfaces.ITenantHookManager 接口
type TenantHookManager struct {
	config       interfaces.IPowerClawConfig
	hookCategory HookCategory // "tenant"
	hooks        map[string]*HookRegistration // id -> 钩子配置
	hookers      map[string]ITenantHooker     // id -> 钩子实例
	mu           sync.RWMutex
	logger       interfaces.ILogger
	loaded       bool
}

// NewTenantHookManager 创建租户钩子管理器
func NewTenantHookManager(config interfaces.IPowerClawConfig, logger interfaces.ILogger) *TenantHookManager {
	return &TenantHookManager{
		config:       config,
		hookCategory: HookCategoryTenant,
		hooks:        make(map[string]*HookRegistration),
		hookers:      make(map[string]ITenantHooker),
		logger:       logger,
	}
}

// Initialize 初始化管理器
// 1. 扫描 hooks/<hookCategory> 目录加载所有钩子配置
// 2. 通过 hook_factory 创建实例
// 3. 启动所有钩子（连接到子模块）
func (m *TenantHookManager) Initialize() error {
	m.mu.Lock()
	defer m.mu.Unlock()

	// 加载钩子配置
	if err := m.loadHooks(); err != nil {
		return fmt.Errorf("加载租户钩子配置失败: %w", err)
	}

	// 通过 hook_factory 创建实例
	for id, reg := range m.hooks {
		hooker, err := CreateTenantHooker(reg, m.logger)
		if err != nil {
			if m.logger != nil {
				m.logger.Error(fmt.Sprintf("[TenantHookManager] 创建钩子 %s 失败", id), err)
			}
			continue
		}
		m.hookers[id] = hooker
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("[TenantHookManager] 钩子 %s 已加载 (类型: %s)", id, reg.HookType))
		}
	}

	// 启动所有钩子（连接到子模块）
	for id, hooker := range m.hookers {
		if err := hooker.Start(); err != nil {
			if m.logger != nil {
				m.logger.Error(fmt.Sprintf("[TenantHookManager] 启动钩子 %s 失败", id), err)
			}
		}
	}

	m.loaded = true
	return nil
}

// loadHooks 从 hooks/<hookCategory> 目录加载所有钩子配置
func (m *TenantHookManager) loadHooks() error {
	hooksDir := filepath.Join(m.config.GetRootDir(), "hooks", string(m.hookCategory))

	// 确保 hooks 目录存在
	if err := os.MkdirAll(hooksDir, 0755); err != nil {
		return fmt.Errorf("创建 hooks 目录失败: %w", err)
	}

	// 扫描 hooks 目录下的子目录
	entries, err := os.ReadDir(hooksDir)
	if err != nil {
		return fmt.Errorf("读取 hooks 目录失败: %w", err)
	}

	loadedCount := 0
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}

		hookName := entry.Name()
		hookDir := filepath.Join(hooksDir, hookName)

		hookReg, err := loadHookFromDir(hookName, hookDir, m.hookCategory)
		if err != nil {
			if m.logger != nil {
				m.logger.Error(fmt.Sprintf("[TenantHookManager] 加载钩子 %s 失败", hookName), err)
			}
			continue
		}

		m.hooks[hookReg.Id] = hookReg
		loadedCount++
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[TenantHookManager] 成功加载 %d 个钩子", loadedCount))
	}

	return nil
}

// GetHooker 根据钩子 id 获取钩子实例
func (m *TenantHookManager) GetHooker(id string) (ITenantHooker, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	hooker, ok := m.hookers[id]
	return hooker, ok
}

// GetAllHookers 获取所有已加载的钩子实例
func (m *TenantHookManager) GetAllHookers() map[string]ITenantHooker {
	m.mu.RLock()
	defer m.mu.RUnlock()
	result := make(map[string]ITenantHooker, len(m.hookers))
	for k, v := range m.hookers {
		result[k] = v
	}
	return result
}

// Shutdown 停止所有钩子（kill 子进程、断开连接）
func (m *TenantHookManager) Shutdown() {
	m.mu.RLock()
	defer m.mu.RUnlock()

	if m.logger != nil {
		m.logger.Info("[TenantHookManager] 正在停止所有钩子...")
	}

	for id, hooker := range m.hookers {
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("[TenantHookManager] 停止钩子: %s", id))
		}
		hooker.Stop()
	}

	if m.logger != nil {
		m.logger.Info("[TenantHookManager] 所有钩子已停止")
	}
}

// IsLoaded 是否已加载
func (m *TenantHookManager) IsLoaded() bool {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.loaded
}

// Authenticate 通过 token 去租户系统进行认证，返回用户信息
// 遍历所有已加载的租户钩子，调用第一个支持认证的钩子
func (m *TenantHookManager) Authenticate(token string, userInfo interfaces.IUser) (interfaces.IUser, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	// 查找支持认证的钩子
	for _, hooker := range m.hookers {
		return hooker.Authenticate(token, userInfo)
	}

	return interfaces.IUser{}, fmt.Errorf("没有可用的租户认证钩子")
}
