package hookers

import (
	"fmt"
	"sync"

	"power-claw-bot/common/interfaces"
)

// TenantHookManager 租户钩子管理器（服务端）
// 负责加载租户钩子配置、管理租户钩子实例
type TenantHookManager struct {
	store       *HookStore
	hookers     map[string]IHooker   // id -> 钩子实例
	grpcHooks   map[string]IGrpcHook // id -> gRPC 钩子实例（用于延迟绑定连接）
	mu          sync.RWMutex
	logger      interfaces.ILogger
	loaded      bool
}

// NewTenantHookManager 创建租户钩子管理器
func NewTenantHookManager(config interfaces.IPowerClawConfig, logger interfaces.ILogger) *TenantHookManager {
	return &TenantHookManager{
		store:     NewHookStore(config, logger, HookCategoryTenant),
		hookers:   make(map[string]IHooker),
		grpcHooks: make(map[string]IGrpcHook),
		logger:    logger,
	}
}

// Initialize 初始化管理器
// 1. 通过 HookStore 加载所有租户钩子配置
// 2. 为 grpc 类型创建 TenantGrpcHook 实例（无连接状态）
func (m *TenantHookManager) Initialize() error {
	m.mu.Lock()
	defer m.mu.Unlock()

	// 加载钩子配置
	if err := m.store.Initialize(); err != nil {
		return fmt.Errorf("加载租户钩子配置失败: %w", err)
	}

	// 获取所有已加载的钩子注册信息
	allHooks := m.store.GetAllHooks()

	// 为 grpc 类型创建 TenantGrpcHook 实例
	for id, reg := range allHooks {
		if reg.HookType == HookTypeGrpc {
			// 创建 TenantGrpcHook 实例（无连接状态）
			grpcHook := NewTenantGrpcHook(reg.Id, string(reg.HookCategory), reg.Name)
			m.grpcHooks[id] = grpcHook
			m.hookers[id] = grpcHook
			if m.logger != nil {
				m.logger.Info(fmt.Sprintf("[TenantHookManager] 预创建 gRPC 钩子 %s (ID: %s)", reg.Name, id))
			}
		} else {
			// 非 grpc 类型使用工厂创建
			hooker, err := CreateHooker(reg)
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
	}

	m.loaded = true
	return nil
}

// GetHookStore 获取钩子存储
func (m *TenantHookManager) GetHookStore() *HookStore {
	return m.store
}

// GetHooker 根据钩子 id 获取钩子实例
func (m *TenantHookManager) GetHooker(id string) (IHooker, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	hooker, ok := m.hookers[id]
	return hooker, ok
}

// GetGrpcHook 根据钩子 id 获取 gRPC 钩子实例
func (m *TenantHookManager) GetGrpcHook(id string) (IGrpcHook, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	hook, ok := m.grpcHooks[id]
	return hook, ok
}

// AddHooker 添加钩子实例
func (m *TenantHookManager) AddHooker(id string, hooker IHooker) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.hookers[id] = hooker
}

// AddGrpcHook 添加 gRPC 钩子实例
func (m *TenantHookManager) AddGrpcHook(id string, hook IGrpcHook) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.grpcHooks[id] = hook
	m.hookers[id] = hook.(IHooker)
}

// GetAllHookers 获取所有已加载的钩子实例
func (m *TenantHookManager) GetAllHookers() map[string]IHooker {
	m.mu.RLock()
	defer m.mu.RUnlock()
	result := make(map[string]IHooker, len(m.hookers))
	for k, v := range m.hookers {
		result[k] = v
	}
	return result
}

// GetAllGrpcHooks 获取所有 gRPC 钩子实例
func (m *TenantHookManager) GetAllGrpcHooks() map[string]IGrpcHook {
	m.mu.RLock()
	defer m.mu.RUnlock()
	result := make(map[string]IGrpcHook, len(m.grpcHooks))
	for k, v := range m.grpcHooks {
		result[k] = v
	}
	return result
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
		// 尝试调用认证方法
		// 注意：IHooker 接口没有 Authenticate 方法，需要类型断言
		if authenticator, ok := hooker.(interface {
			Authenticate(token string, userInfo interfaces.IUser) (interfaces.IUser, error)
		}); ok {
			return authenticator.Authenticate(token, userInfo)
		}
	}

	return interfaces.IUser{}, fmt.Errorf("没有可用的租户认证钩子")
}
