package hookers

import (
	"context"
	"encoding/json"

	"power-claw-bot/common/config"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"

	"github.com/firasdarwish/ore"
)

// HookManager 钩子管理器，实现 IHookManager 接口
type HookManager struct {
	store    *HookStore
	executor *HookExecutor
	logger   interfaces.ILogger
}

// NewHookManager 创建钩子管理器
func NewHookManager() *HookManager {
	logger := serverids.GetLogger()
	config := serverids.GetPowerClawConfig()

	store := NewHookStore(config, logger)
	executor := NewHookExecutor(store, logger)

	return &HookManager{
		store:    store,
		executor: executor,
		logger:   logger,
	}
}

// Initialize 初始化管理器
func (m *HookManager) Initialize() error {
	return m.store.Initialize()
}

// BeforeSessionMessage SessionMessage 运行前钩子
// 返回 error 则中断执行
func (m *HookManager) BeforeSessionMessage(context *interfaces.IUserWorkflowSessionContext, message string) error {
	sessionCtx := m.buildUserSessionContext(*context, message)
	return m.executor.BeforeSessionMessage(sessionCtx)
}

// AfterSessionMessage SessionMessage 运行后钩子
// fire-and-forget，并行执行
func (m *HookManager) AfterSessionMessage(context *interfaces.IUserWorkflowSessionContext) {
	sessionCtx := m.buildUserSessionContext(*context, "")
	m.executor.AfterSessionMessage(sessionCtx)
}

// BeforeTool 工具调用前钩子
// 返回 error 则跳过调用，设置工具结果为错误内容
func (m *HookManager) BeforeTool(context *interfaces.IUserWorkflowSessionContext, toolContext *interfaces.ToolCallContext, args *map[string]interface{}) error {
	hookToolCtx := m.buildHookToolCallContext(*context, toolContext, args, "")
	return m.executor.BeforeTool(hookToolCtx)
}

// AfterTool 工具调用后钩子
// fire-and-forget，并行执行
func (m *HookManager) AfterTool(context *interfaces.IUserWorkflowSessionContext, toolContext *interfaces.ToolCallContext, result string) {
	hookToolCtx := m.buildHookToolCallContext(*context, toolContext, nil, result)
	m.executor.AfterTool(hookToolCtx)
}

// buildUserSessionContext 从 IUserWorkflowSessionContext 构建 UserSessionContext
func (m *HookManager) buildUserSessionContext(context interfaces.IUserWorkflowSessionContext, message string) *messages.UserSessionContext {
	return &messages.UserSessionContext{
		Username:    context.GetUsername(),
		Message:     message,
		SessionId:   context.GetSessionId(),
		Title:       context.GetTitle(),
		TokensUsage: m.aggregateTokensUsage(context.GetUsedModels()),
	}
}

// buildHookToolCallContext 构建 HookToolCallContext
func (m *HookManager) buildHookToolCallContext(
	context interfaces.IUserWorkflowSessionContext,
	toolContext *interfaces.ToolCallContext,
	args *map[string]interface{},
	result string,
) *messages.HookToolCallContext {
	// 将 args 转为 JSON 字符串
	argsStr := ""
	if args != nil {
		data, err := json.Marshal(*args)
		if err == nil {
			argsStr = string(data)
		}
	}

	return &messages.HookToolCallContext{
		ToolName:  toolContext.ToolName,
		Args:      argsStr,
		Result:    result,
		SessionId: context.GetSessionId(),
		Title:     context.GetTitle(),
	}
}

// aggregateTokensUsage 聚合所有模型的 token 使用统计
func (m *HookManager) aggregateTokensUsage(usedModels map[string]config.TokensUsage) config.TokensUsage {
	var total config.TokensUsage
	for _, usage := range usedModels {
		total.PromptTokens += usage.PromptTokens
		total.CompletionTokens += usage.CompletionTokens
		total.TotalTokens += usage.TotalTokens
		total.CacheTokens += usage.CacheTokens
	}
	return total
}

// Register 将 HookManager 注册为 ore 容器中的单例
func Register() {
	ore.RegisterFunc[interfaces.IHookManager](ore.Singleton, func(ctx context.Context) (interfaces.IHookManager, context.Context) {
		manager := NewHookManager()
		// 初始化时从磁盘加载钩子配置
		if err := manager.Initialize(); err != nil {
			logger := serverids.GetLogger()
			if logger != nil {
				logger.Error("[HookManager] 初始化失败", err)
			}
		}
		return manager, ctx
	})
}
