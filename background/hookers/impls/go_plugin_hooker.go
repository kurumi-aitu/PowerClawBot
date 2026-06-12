package impls

import (
	"fmt"
	"plugin"

	"power-claw-bot/hookers"

	"google.golang.org/grpc"
)

// GoPluginHooker Go 插件钩子实现
// 通过 Go plugin 机制加载 .so 文件执行钩子逻辑
type GoPluginHooker struct {
	reg        *hookers.HookRegistration
	handleHook func(triggerType string, data interface{}) (*hookers.HookResponse, error)
}

// NewGoPluginHooker 创建 Go 插件钩子实例
// 加载 .so 插件文件，查找 HandleHook 导出函数
func NewGoPluginHooker(reg *hookers.HookRegistration) (*GoPluginHooker, error) {
	if reg.PluginPath == "" {
		return nil, fmt.Errorf("插件路径为空")
	}

	// 加载插件
	p, err := plugin.Open(reg.PluginPath)
	if err != nil {
		return nil, fmt.Errorf("加载插件 %s 失败: %w", reg.PluginPath, err)
	}

	// 查找 HandleHook 导出函数
	// 约定：插件需要导出 HandleHook 函数，签名：
	// func HandleHook(triggerType string, data interface{}) (*HookResponse, error)
	sym, err := p.Lookup("HandleHook")
	if err != nil {
		return nil, fmt.Errorf("查找 HandleHook 函数失败: %w", err)
	}

	// 类型断言
	handleHook, ok := sym.(func(string, interface{}) (*hookers.HookResponse, error))
	if !ok {
		return nil, fmt.Errorf("HandleHook 函数签名不正确，期望: func(string, interface{}) (*HookResponse, error)")
	}

	hooker := &GoPluginHooker{
		reg:        reg,
		handleHook: handleHook,
	}

	// 尝试调用插件的 Init 函数（可选）
	// 约定：插件可以导出 Init 函数，签名为 func(*HookRegistration) error
	// 用于在执行前初始化插件配置（如从 Extra 中读取自定义配置）
	if initSym, err := p.Lookup("Init"); err == nil {
		if initFn, ok := initSym.(func(*hookers.HookRegistration) error); ok {
			if err := initFn(reg); err != nil {
				return nil, fmt.Errorf("插件初始化失败: %w", err)
			}
		}
	}

	return hooker, nil
}

// GetId 获取钩子标识
func (g *GoPluginHooker) GetId() string {
	return g.reg.Id
}

// GetHookType 获取钩子类型
func (g *GoPluginHooker) GetHookType() string {
	return string(g.reg.HookType)
}

// GetName 获取钩子名称
func (g *GoPluginHooker) GetName() string {
	return g.reg.Name
}

// GetReady 获取钩子是否已准备就绪
func (g *GoPluginHooker) GetReady() bool {
	return true
}

// GetHookPoints 获取钩子作用点
func (g *GoPluginHooker) GetHookPoints() []string {
	points := make([]string, len(g.reg.HookPoints))
	for i, p := range g.reg.HookPoints {
		points[i] = string(p)
	}
	return points
}

// Start 启动钩子
func (g *GoPluginHooker) Start() error {
	return nil
}

// Restart 重启钩子
func (g *GoPluginHooker) Restart() error {
	return nil
}

// SetConn 设置连接对象
func (g *GoPluginHooker) SetConn(conn *grpc.ClientConn) {
}

// BeforeSessionMessage SessionMessage 运行前钩子
func (g *GoPluginHooker) BeforeSessionMessage(ctx *hookers.UserSessionContext) error {
	return g.executeHook(hookers.HookTriggerBeforeSessionMessage, ctx)
}

// AfterSessionMessage SessionMessage 运行后钩子
// fire-and-forget，忽略错误
func (g *GoPluginHooker) AfterSessionMessage(ctx *hookers.UserSessionContext) {
	_ = g.executeHook(hookers.HookTriggerAfterSessionMessage, ctx)
}

// BeforeTool 工具调用前钩子
func (g *GoPluginHooker) BeforeTool(toolCtx *hookers.HookToolCallContext) error {
	return g.executeHook(hookers.HookTriggerBeforeTool, toolCtx)
}

// AfterTool 工具调用后钩子
// fire-and-forget，忽略错误
func (g *GoPluginHooker) AfterTool(toolCtx *hookers.HookToolCallContext, result string) {
	toolCtx.Result = result
	_ = g.executeHook(hookers.HookTriggerAfterTool, toolCtx)
}

// executeHook 执行插件钩子
// 直接传递 context 给插件，触发类型作为独立参数
func (g *GoPluginHooker) executeHook(triggerType hookers.HookTriggerType, data interface{}) error {
	// 调用插件
	resp, err := g.handleHook(string(triggerType), data)
	if err != nil {
		return fmt.Errorf("插件执行失败: %w", err)
	}

	// 如果响应包含错误信息，返回错误
	if resp != nil && resp.Error != "" {
		return fmt.Errorf("%s", resp.Error)
	}

	return nil
}
