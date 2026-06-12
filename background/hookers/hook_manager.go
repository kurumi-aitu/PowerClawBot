package hookers

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"

	"gopkg.in/yaml.v3"
)

// MessageHookManager 消息钩子管理器（服务端）
// 负责加载消息钩子配置、创建钩子实例、执行钩子生命周期
// 实现 interfaces.IHookManager 接口
type MessageHookManager struct {
	config    interfaces.IPowerClawConfig
	hookType  HookType // "message"
	hooks     map[string]*HookRegistration // id -> 钩子配置
	hookers   map[string]IMessageHooker    // id -> 钩子实例
	server    *HookServerManager           // 共享的服务器实例
	mu        sync.RWMutex
	logger    interfaces.ILogger
	loaded    bool
	userManager interfaces.IUserManager
}

// NewMessageHookManager 创建消息钩子管理器
func NewMessageHookManager(config interfaces.IPowerClawConfig, logger interfaces.ILogger, server *HookServerManager) *MessageHookManager {
	return &MessageHookManager{
		config:      config,
		hookType:    HookType(HookCategoryMessage),
		hooks:       make(map[string]*HookRegistration),
		hookers:     make(map[string]IMessageHooker),
		server:      server,
		logger:      logger,
		userManager: serverids.GetUserManager(),
	}
}

// Initialize 初始化管理器
// 1. 扫描 hooks/<hookType> 目录加载所有钩子配置
// 2. 通过 hook_factory 创建实例
// 3. 调用 Start() 启动钩子
func (hm *MessageHookManager) Initialize() error {
	hm.mu.Lock()
	defer hm.mu.Unlock()

	// 加载钩子配置
	if err := hm.loadHooks(); err != nil {
		return fmt.Errorf("加载消息钩子配置失败: %w", err)
	}

	// 通过 hook_factory 创建实例
	for id, reg := range hm.hooks {
		hooker, err := CreateMessageHooker(reg)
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

	hm.loaded = true
	return nil
}

// loadHooks 从 hooks/<hookType> 目录加载所有钩子配置
func (hm *MessageHookManager) loadHooks() error {
	hooksDir := filepath.Join(hm.config.GetRootDir(), "hooks", string(hm.hookType))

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

		hookReg, err := loadHookFromDir(hookName, hookDir, hm.hookType)
		if err != nil {
			if hm.logger != nil {
				hm.logger.Error(fmt.Sprintf("[MessageHookManager] 加载钩子 %s 失败", hookName), err)
			}
			continue
		}

		hm.hooks[hookReg.Id] = hookReg
		loadedCount++
	}

	if hm.logger != nil {
		hm.logger.Info(fmt.Sprintf("[MessageHookManager] 成功加载 %d 个钩子", loadedCount))
	}

	return nil
}

// StartAll 启动所有钩子
func (hm *MessageHookManager) StartAll() error {
	hm.mu.RLock()
	defer hm.mu.RUnlock()

	for id, hooker := range hm.hookers {
		if err := hooker.Start(); err != nil {
			if hm.logger != nil {
				hm.logger.Error(fmt.Sprintf("[MessageHookManager] 启动钩子 %s 失败", id), err)
			}
		}
	}
	return nil
}

// GetHooker 根据钩子 id 获取钩子实例
func (hm *MessageHookManager) GetHooker(id string) (IMessageHooker, bool) {
	hm.mu.RLock()
	defer hm.mu.RUnlock()
	hooker, ok := hm.hookers[id]
	return hooker, ok
}

// GetAllHookers 获取所有已加载的钩子实例
func (hm *MessageHookManager) GetAllHookers() map[string]IMessageHooker {
	hm.mu.RLock()
	defer hm.mu.RUnlock()
	result := make(map[string]IMessageHooker, len(hm.hookers))
	for k, v := range hm.hookers {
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
		go func(h IMessageHooker) {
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
		go func(h IMessageHooker) {
			defer wg.Done()
			h.AfterTool(ctx, result)
		}(hooker)
	}
	wg.Wait()
}

// findMatchingHooks 查找匹配触发点和工具名的钩子实例
func (hm *MessageHookManager) findMatchingHooks(triggerType HookTriggerType, toolName string) []IMessageHooker {
	hm.mu.RLock()
	defer hm.mu.RUnlock()

	var result []IMessageHooker

	for _, hook := range hm.hooks {
		// 检查是否启用
		if !hook.Enable {
			continue
		}

		// 检查触发点类型
		matched := false
		for _, point := range hook.HookPoints {
			if point == triggerType {
				matched = true
				break
			}
		}
		if !matched {
			continue
		}

		// 检查匹配规则
		// 仅当 toolName 非空（工具级钩子）时，才检查 targetTool 匹配
		// toolName 为空表示 session 级钩子，不需要匹配 targetTool
		if toolName != "" && hook.Extra != nil {
			if targetTool, ok := hook.Extra["targetTool"].(string); ok && targetTool != "" && targetTool != toolName {
				continue
			}
		}

		// 查找对应的钩子实例
		if hooker, ok := hm.hookers[hook.Id]; ok {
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

// loadHookFromDir 从目录加载钩子配置（共享函数）
func loadHookFromDir(hookName string, hookDir string, hookType HookType) (*HookRegistration, error) {
	configPath := filepath.Join(hookDir, "hook.yaml")

	// 读取 YAML 配置
	data, err := os.ReadFile(configPath)
	if err != nil {
		return nil, fmt.Errorf("读取配置文件失败: %w", err)
	}

	// 解析 YAML
	var hookConfig HookConfig
	if err := yaml.Unmarshal(data, &hookConfig); err != nil {
		return nil, fmt.Errorf("解析配置文件失败: %w", err)
	}

	// 验证必填字段
	if hookConfig.Id == "" {
		return nil, fmt.Errorf("id 不能为空")
	}
	if hookConfig.Name == "" {
		hookConfig.Name = hookName
	}
	if hookConfig.HookType == "" {
		return nil, fmt.Errorf("hookType 不能为空")
	}
	if len(hookConfig.HookPoints) == 0 {
		return nil, fmt.Errorf("hookPoints 不能为空")
	}

	// 设置钩子分类（根据目录路径）
	if hookConfig.HookCategory == "" {
		hookConfig.HookCategory = HookCategory(hookType)
	}

	// Enable 默认为 true（Go bool 默认值是 false，需要显式处理）
	// 如果 YAML 中没有明确设置 enable 字段，默认启用
	if !hookConfig.Enable {
		// 检查 YAML 中是否明确设置了 enable 字段
		var rawConfig map[string]interface{}
		if err := yaml.Unmarshal(data, &rawConfig); err == nil {
			if _, exists := rawConfig["enable"]; !exists {
				hookConfig.Enable = true
			}
		}
	}

	// 验证 hookType
	if !isValidHookType(hookConfig.HookType) {
		return nil, fmt.Errorf("无效的 hookType: %s", hookConfig.HookType)
	}

	// grpc 类型必须有 command 字段
	if hookConfig.HookType == HookTypeGrpc && hookConfig.Command == "" {
		return nil, fmt.Errorf("grpc 类型必须配置 command 字段")
	}

	// 验证 hookPoints
	for _, point := range hookConfig.HookPoints {
		if !IsValidTriggerType(point) {
			return nil, fmt.Errorf("无效的 hookPoint: %s", point)
		}
	}

	// 检查 hook.so 是否存在（goPlugin 类型）
	pluginPath := ""
	if hookConfig.HookType == HookTypeGoPlugin {
		soPath := filepath.Join(hookDir, "hook.so")
		if _, err := os.Stat(soPath); err != nil {
			return nil, fmt.Errorf("goPlugin 类型需要 hook.so 文件: %w", err)
		}
		pluginPath = soPath
	}

	// 构建 HookRegistration
	hookReg := &HookRegistration{
		Id:           hookConfig.Id,
		Name:         hookConfig.Name,
		Describe:     hookConfig.Describe,
		HookCategory: hookConfig.HookCategory,
		HookType:     hookConfig.HookType,
		HookPoints:   hookConfig.HookPoints,
		Enable:       hookConfig.Enable,
		Command:      hookConfig.Command,
		Endpoint:     hookConfig.Endpoint,
		ConfigPath:   configPath,
		PluginPath:   pluginPath,
		Extra:        hookConfig.Extra,
		CreateTime:   time.Now().UnixMilli(),
		UpdateTime:   time.Now().UnixMilli(),
	}

	return hookReg, nil
}

// isValidHookType 验证钩子类型是否有效
func isValidHookType(hookType HookType) bool {
	switch hookType {
	case HookTypeGoPlugin, HookTypeGrpc, HookTypeWebhook:
		return true
	default:
		return false
	}
}

// IsValidTriggerType 验证触发点类型是否有效
func IsValidTriggerType(triggerType HookTriggerType) bool {
	switch triggerType {
	case HookTriggerBeforeSessionMessage,
		HookTriggerAfterSessionMessage,
		HookTriggerBeforeTool,
		HookTriggerAfterTool:
		return true
	default:
		return false
	}
}
