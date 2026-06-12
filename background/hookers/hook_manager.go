package hookers

import (
	"encoding/json"
	"fmt"
	"sync"

	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
)

// MessageHookManager 消息钩子管理器（服务端）
// 负责加载消息钩子配置、创建钩子实例、执行钩子生命周期
// 实现 interfaces.IHookManager 接口
type MessageHookManager struct {
	store       *HookStore
	hookers     map[string]IHooker // id -> 钩子实例
	grpcHooks   map[string]IGrpcHook // id -> gRPC 钩子实例（用于延迟绑定连接）
	mu          sync.RWMutex
	logger      interfaces.ILogger
	loaded      bool
	userManager interfaces.IUserManager
}

// NewMessageHookManager 创建消息钩子管理器
func NewMessageHookManager(config interfaces.IPowerClawConfig, logger interfaces.ILogger) *MessageHookManager {
	return &MessageHookManager{
		store:       NewHookStore(config, logger, HookCategoryMessage),
		hookers:     make(map[string]IHooker),
		grpcHooks:   make(map[string]IGrpcHook),
		logger:      logger,
		userManager: serverids.GetUserManager(),
	}
}

// Initialize 初始化管理器
// 1. 通过 HookStore 加载所有钩子配置
// 2. 为 grpc 类型创建 MessageGrpcHook 实例（无连接状态）
func (hm *MessageHookManager) Initialize() error {
	hm.mu.Lock()
	defer hm.mu.Unlock()

	// 加载钩子配置
	if err := hm.store.Initialize(); err != nil {
		return fmt.Errorf("加载消息钩子配置失败: %w", err)
	}

	// 获取所有已加载的钩子注册信息
	allHooks := hm.store.GetAllHooks()

	// 为 grpc 类型创建 MessageGrpcHook 实例
	for id, reg := range allHooks {
		if reg.HookType == HookTypeGrpc {
			// 创建 MessageGrpcHook 实例（无连接状态）
			grpcHook := NewMessageGrpcHook(reg.Id, string(reg.HookCategory), reg.Name)
			hm.grpcHooks[id] = grpcHook
			hm.hookers[id] = grpcHook
			if hm.logger != nil {
				hm.logger.Info(fmt.Sprintf("[MessageHookManager] 预创建 gRPC 钩子 %s (ID: %s)", reg.Name, id))
			}
		} else {
			// 非 grpc 类型使用工厂创建
			hooker, err := CreateHooker(reg)
			if err != nil {
				if hm.logger != nil {
					hm.logger.Error(fmt.Sprintf("[MessageHookManager] 创建钩子 %s 失败", id), err)
				}
				continue
			}
			hm.hookers[id] = hooker
			if hm.logger != nil {
				hm.logger.Info(fmt.Sprintf("[MessageHookManager] 钩子 %s 已加载 (类型: %s)", id, reg.HookType))
			}
		}
	}

	hm.loaded = true
	return nil
}

// GetHookStore 获取钩子存储
func (hm *MessageHookManager) GetHookStore() *HookStore {
	return hm.store
}

// GetHooker 根据钩子 id 获取钩子实例
func (hm *MessageHookManager) GetHooker(id string) (IHooker, bool) {
	hm.mu.RLock()
	defer hm.mu.RUnlock()
	hooker, ok := hm.hookers[id]
	return hooker, ok
}

// GetGrpcHook 根据钩子 id 获取 gRPC 钩子实例
func (hm *MessageHookManager) GetGrpcHook(id string) (IGrpcHook, bool) {
	hm.mu.RLock()
	defer hm.mu.RUnlock()
	hook, ok := hm.grpcHooks[id]
	return hook, ok
}

// AddHooker 添加钩子实例
func (hm *MessageHookManager) AddHooker(id string, hooker IHooker) {
	hm.mu.Lock()
	defer hm.mu.Unlock()
	hm.hookers[id] = hooker
}

// AddGrpcHook 添加 gRPC 钩子实例
func (hm *MessageHookManager) AddGrpcHook(id string, hook IGrpcHook) {
	hm.mu.Lock()
	defer hm.mu.Unlock()
	hm.grpcHooks[id] = hook
	hm.hookers[id] = hook.(IHooker)
}

// GetAllHookers 获取所有已加载的钩子实例
func (hm *MessageHookManager) GetAllHookers() map[string]IHooker {
	hm.mu.RLock()
	defer hm.mu.RUnlock()
	result := make(map[string]IHooker, len(hm.hookers))
	for k, v := range hm.hookers {
		result[k] = v
	}
	return result
}

// GetAllGrpcHooks 获取所有 gRPC 钩子实例
func (hm *MessageHookManager) GetAllGrpcHooks() map[string]IGrpcHook {
	hm.mu.RLock()
	defer hm.mu.RUnlock()
	result := make(map[string]IGrpcHook, len(hm.grpcHooks))
	for k, v := range hm.grpcHooks {
		result[k] = v
	}
	return result
}

// IsLoaded 是否已加载
func (hm *MessageHookManager) IsLoaded() bool {
	hm.mu.RLock()
	defer hm.mu.RUnlock()
	return hm.loaded
}

// BeforeSessionMessage SessionMessage 运行前钩子
// 串行执行所有匹配的钩子，遇到第一个错误立即返回
func (hm *MessageHookManager) BeforeSessionMessage(workflowCtx *interfaces.IUserWorkflowSessionContext, message string) error {
	// 转换为内部上下文
	ctx := hm.toUserSessionContext(*workflowCtx, message)

	hooks := hm.findMatchingHooks(HookTriggerBeforeSessionMessage, "")
	for _, hooker := range hooks {
		if err := hooker.BeforeSessionMessage(ctx); err != nil {
			return err
		}
	}
	return nil
}

// AfterSessionMessage SessionMessage 运行后钩子
// 并行执行所有匹配的钩子（fire-and-forget）
func (hm *MessageHookManager) AfterSessionMessage(workflowCtx *interfaces.IUserWorkflowSessionContext) {
	// 转换为内部上下文
	ctx := hm.toUserSessionContext(*workflowCtx, "")

	hooks := hm.findMatchingHooks(HookTriggerAfterSessionMessage, "")
	var wg sync.WaitGroup
	for _, hooker := range hooks {
		wg.Add(1)
		go func(h IHooker) {
			defer wg.Done()
			h.AfterSessionMessage(ctx)
		}(hooker)
	}
	wg.Wait()
}

// BeforeTool 工具调用前钩子
// 串行执行所有匹配的钩子，遇到第一个错误立即返回
func (hm *MessageHookManager) BeforeTool(workflowCtx *interfaces.IUserWorkflowSessionContext, toolCtx *interfaces.ToolCallContext, args *map[string]interface{}) error {
	// 转换为内部上下文
	ctx := hm.toToolCallContext(*workflowCtx, toolCtx, args, "")

	hooks := hm.findMatchingHooks(HookTriggerBeforeTool, toolCtx.ToolName)
	for _, hooker := range hooks {
		if err := hooker.BeforeTool(ctx); err != nil {
			return err
		}
	}
	return nil
}

// AfterTool 工具调用后钩子
// 并行执行所有匹配的钩子（fire-and-forget）
func (hm *MessageHookManager) AfterTool(workflowCtx *interfaces.IUserWorkflowSessionContext, toolCtx *interfaces.ToolCallContext, result string) {
	// 转换为内部上下文
	ctx := hm.toToolCallContext(*workflowCtx, toolCtx, nil, result)

	hooks := hm.findMatchingHooks(HookTriggerAfterTool, toolCtx.ToolName)
	var wg sync.WaitGroup
	for _, hooker := range hooks {
		wg.Add(1)
		go func(h IHooker) {
			defer wg.Done()
			h.AfterTool(ctx, result)
		}(hooker)
	}
	wg.Wait()
}

// findMatchingHooks 查找匹配触发点和工具名的钩子实例
func (hm *MessageHookManager) findMatchingHooks(triggerType HookTriggerType, toolName string) []IHooker {
	hm.mu.RLock()
	defer hm.mu.RUnlock()

	// 通过 HookStore 查找匹配的钩子注册信息
	matchedRegs := hm.store.FindMatchingHooks(triggerType, toolName)

	// 转换为已加载的钩子实例
	var result []IHooker
	for _, reg := range matchedRegs {
		if hooker, ok := hm.hookers[reg.Id]; ok {
			result = append(result, hooker)
		}
	}
	return result
}

// toUserSessionContext 将 IUserWorkflowSessionContext 转换为内部 UserSessionContext
func (hm *MessageHookManager) toUserSessionContext(workflowCtx interfaces.IUserWorkflowSessionContext, message string) *UserSessionContext {
	user, err := hm.userManager.GetUser(workflowCtx.GetUsername())
	if user == nil || err != nil {
		return nil
	}

	totalTokenUsage := 0
	for _, usage := range workflowCtx.GetUsedModels() {
		totalTokenUsage += usage.TotalTokens
	}

	return &UserSessionContext{
		SessionId:   workflowCtx.GetSessionId(),
		Title:       workflowCtx.GetTitle(),
		Message:     message,
		User:        *user,
		TokensUsage: totalTokenUsage,
	}
}

// toToolCallContext 将 ToolCallContext 转换为内部 HookToolCallContext
func (hm *MessageHookManager) toToolCallContext(workflowCtx interfaces.IUserWorkflowSessionContext, toolCtx *interfaces.ToolCallContext, args *map[string]interface{}, result string) *HookToolCallContext {
	ctx := &HookToolCallContext{
		ToolName:  toolCtx.ToolName,
		SessionId: workflowCtx.GetSessionId(),
		Title:     workflowCtx.GetTitle(),
		Result:    result,
	}

	// 序列化 args 为 JSON 格式
	if args != nil {
		jsonBytes, err := json.Marshal(*args)
		if err != nil {
			if hm.logger != nil {
				hm.logger.Warn(fmt.Sprintf("[MessageHookManager] 序列化工具参数失败: %v", err))
			}
			ctx.Args = "{}"
		} else {
			ctx.Args = string(jsonBytes)
		}
	}

	return ctx
}
