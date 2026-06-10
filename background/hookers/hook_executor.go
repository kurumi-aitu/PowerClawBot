package hookers

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"plugin"
	"sync"
	"time"

	"power-claw-bot/common/interfaces"
)

// HookExecutor 钩子执行器
type HookExecutor struct {
	store  *HookStore
	logger interfaces.ILogger
	client *http.Client
	// 插件缓存，避免重复加载
	pluginCache map[string]*plugin.Plugin
	pluginMu    sync.RWMutex
}

// NewHookExecutor 创建钩子执行器
func NewHookExecutor(store *HookStore, logger interfaces.ILogger) *HookExecutor {
	return &HookExecutor{
		store:  store,
		logger: logger,
		client: &http.Client{
			Timeout: 10 * time.Second,
		},
		pluginCache: make(map[string]*plugin.Plugin),
	}
}

// BeforeSessionMessage SessionMessage 运行前钩子
// 串行执行，遇到第一个错误立即返回
func (e *HookExecutor) BeforeSessionMessage(context *UserSessionContext) error {
	hooks := e.store.FindMatchingHooks(HookTriggerBeforeSessionMessage, "")
	if len(hooks) == 0 {
		return nil
	}

	hookEvent := HookEvent{
		Event:     HookTriggerBeforeSessionMessage,
		SessionId: context.SessionId,
		Username:  context.Username,
		Data:      context,
	}

	for _, hookReg := range hooks {
		resp, err := e.executeHook(hookReg, hookEvent)
		if err != nil {
			if e.logger != nil {
				e.logger.Error(fmt.Sprintf("[HookExecutor] before_session_message 钩子 %s 执行失败", hookReg.Name), err)
			}
			return fmt.Errorf("钩子 %s 执行失败: %w", hookReg.Name, err)
		}
		if resp != nil && resp.Error != "" {
			return fmt.Errorf("%s", resp.Error)
		}
	}
	return nil
}

// AfterSessionMessage SessionMessage 运行后钩子
// 并行执行（fire-and-forget）
func (e *HookExecutor) AfterSessionMessage(context *UserSessionContext) {
	hooks := e.store.FindMatchingHooks(HookTriggerAfterSessionMessage, "")
	if len(hooks) == 0 {
		return
	}

	hookEvent := HookEvent{
		Event:     HookTriggerAfterSessionMessage,
		SessionId: context.SessionId,
		Username:  context.Username,
		Data:      context,
	}

	e.executeAfterHooks(hooks, hookEvent)
}

// BeforeTool 工具调用前钩子
// 串行执行，遇到第一个错误立即返回
func (e *HookExecutor) BeforeTool(toolContext *HookToolCallContext) error {
	hooks := e.store.FindMatchingHooks(HookTriggerBeforeTool, toolContext.ToolName)
	if len(hooks) == 0 {
		return nil
	}

	hookEvent := HookEvent{
		Event:     HookTriggerBeforeTool,
		SessionId: toolContext.SessionId,
		Data:      toolContext,
	}

	for _, hookReg := range hooks {
		resp, err := e.executeHook(hookReg, hookEvent)
		if err != nil {
			if e.logger != nil {
				e.logger.Error(fmt.Sprintf("[HookExecutor] before_tool 钩子 %s 执行失败", hookReg.Name), err)
			}
			return fmt.Errorf("钩子 %s 执行失败: %w", hookReg.Name, err)
		}
		if resp != nil && resp.Error != "" {
			return fmt.Errorf("%s", resp.Error)
		}
	}
	return nil
}

// AfterTool 工具调用后钩子
// 并行执行（fire-and-forget）
func (e *HookExecutor) AfterTool(toolContext *HookToolCallContext) {
	hooks := e.store.FindMatchingHooks(HookTriggerAfterTool, toolContext.ToolName)
	if len(hooks) == 0 {
		return
	}

	hookEvent := HookEvent{
		Event:     HookTriggerAfterTool,
		SessionId: toolContext.SessionId,
		Data:      toolContext,
	}

	e.executeAfterHooks(hooks, hookEvent)
}

// executeAfterHooks 并行执行 after 类型钩子（fire-and-forget）
func (e *HookExecutor) executeAfterHooks(hooks []*HookRegistration, payload HookEvent) {
	var wg sync.WaitGroup
	for _, hookReg := range hooks {
		wg.Add(1)
		go func(h *HookRegistration) {
			defer wg.Done()
			_, err := e.executeHook(h, payload)
			if err != nil && e.logger != nil {
				e.logger.Error(fmt.Sprintf("[HookExecutor] after 钩子 %s 执行失败", h.Name), err)
			}
		}(hookReg)
	}
	wg.Wait()
}

// executeHook 根据钩子类型执行钩子
func (e *HookExecutor) executeHook(hookReg *HookRegistration, payload HookEvent) (*HookResponse, error) {
	switch hookReg.HookType {
	case HookTypeGoPlugin:
		return e.executeGoPlugin(hookReg, payload)
	case HookTypeGrpc:
		return e.executeGrpc(hookReg, payload)
	case HookTypeWebhook:
		return e.executeWebhook(hookReg, payload)
	default:
		return nil, fmt.Errorf("不支持的钩子类型: %s", hookReg.HookType)
	}
}

// loadPlugin 加载 Go 插件（带缓存）
func (e *HookExecutor) loadPlugin(pluginPath string) (*plugin.Plugin, error) {
	e.pluginMu.RLock()
	p, ok := e.pluginCache[pluginPath]
	e.pluginMu.RUnlock()
	if ok {
		return p, nil
	}

	e.pluginMu.Lock()
	defer e.pluginMu.Unlock()

	// 双重检查
	if p, ok = e.pluginCache[pluginPath]; ok {
		return p, nil
	}

	p, err := plugin.Open(pluginPath)
	if err != nil {
		return nil, fmt.Errorf("加载插件失败: %w", err)
	}
	e.pluginCache[pluginPath] = p
	return p, nil
}

// executeGoPlugin 执行 Go 插件
func (e *HookExecutor) executeGoPlugin(hookReg *HookRegistration, payload HookEvent) (*HookResponse, error) {
	if hookReg.PluginPath == "" {
		return nil, fmt.Errorf("插件路径为空")
	}

	// 加载插件（带缓存）
	p, err := e.loadPlugin(hookReg.PluginPath)
	if err != nil {
		return nil, err
	}

	// 查找 Hook 处理函数
	// 约定：插件需要导出 "HandleHook" 函数，签名如下：
	// func HandleHook(event HookEvent) (*HookResponse, error)
	sym, err := p.Lookup("HandleHook")
	if err != nil {
		return nil, fmt.Errorf("查找 HandleHook 函数失败: %w", err)
	}

	// 类型断言
	handleHook, ok := sym.(func(HookEvent) (*HookResponse, error))
	if !ok {
		return nil, fmt.Errorf("HandleHook 函数签名不正确")
	}

	// 调用插件
	resp, err := handleHook(payload)
	if err != nil {
		return nil, fmt.Errorf("插件执行失败: %w", err)
	}

	return resp, nil
}

// executeGrpc 执行 gRPC 调用
func (e *HookExecutor) executeGrpc(hookReg *HookRegistration, payload HookEvent) (*HookResponse, error) {
	// 从 Extra 中获取 gRPC 配置
	endpoint, _ := hookReg.Extra["endpoint"].(string)
	if endpoint == "" {
		return nil, fmt.Errorf("gRPC endpoint 未配置")
	}

	// TODO: 实现 gRPC 调用
	if e.logger != nil {
		e.logger.Warn(fmt.Sprintf("[HookExecutor] gRPC 钩子 %s 暂未实现", hookReg.Name))
	}

	return &HookResponse{}, nil
}

// executeWebhook 执行 Webhook 调用
func (e *HookExecutor) executeWebhook(hookReg *HookRegistration, payload HookEvent) (*HookResponse, error) {
	// 从 Extra 中获取 webhook 配置
	webhookUrl, _ := hookReg.Extra["webhookUrl"].(string)
	if webhookUrl == "" {
		return nil, fmt.Errorf("webhookUrl 未配置")
	}

	timeoutSeconds := e.getTimeoutSeconds(hookReg)

	// 设置超时
	ctx, cancel := context.WithTimeout(context.Background(), time.Duration(timeoutSeconds)*time.Second)
	defer cancel()

	// 序列化请求体
	jsonData, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}

	// 创建请求
	req, err := http.NewRequestWithContext(ctx, "POST", webhookUrl, bytes.NewBuffer(jsonData))
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")

	// 发送请求
	resp, err := e.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()

	// 读取响应
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %w", err)
	}

	// 检查状态码
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("Webhook 返回状态码 %d: %s", resp.StatusCode, string(body))
	}

	// 解析响应
	var hookResp HookResponse
	if err := json.Unmarshal(body, &hookResp); err != nil {
		// 如果解析失败，返回空响应（视为允许）
		if e.logger != nil {
			e.logger.Warn(fmt.Sprintf("[HookExecutor] 解析钩子 %s 响应失败: %v", hookReg.Name, err))
		}
		return &HookResponse{}, nil
	}

	return &hookResp, nil
}

// getTimeoutSeconds 获取 webhook 超时时间（兼容 int 和 float64）
func (e *HookExecutor) getTimeoutSeconds(hookReg *HookRegistration) int {
	if v, ok := hookReg.Extra["timeoutSeconds"].(int); ok && v > 0 {
		return v
	}
	if v, ok := hookReg.Extra["timeoutSeconds"].(float64); ok && v > 0 {
		return int(v)
	}
	return 3
}
