package impls

import (
	"encoding/json"
	"fmt"

	"power-claw-bot/hookers"
)

// GrpcHooker gRPC 钩子实现
// 通过 gRPC 调用远程钩子服务（目前为桩实现，待 gRPC proto 定义后完善）
type GrpcHooker struct {
	reg      *hookers.HookRegistration
	endpoint string
}

func init() {
	hookers.RegisterHookFactory(hookers.HookTypeGrpc, func(reg *hookers.HookRegistration) (hookers.IHooker, error) {
		return NewGrpcHooker(reg)
	})
}

// NewGrpcHooker 创建 gRPC 钩子实例
func NewGrpcHooker(reg *hookers.HookRegistration) (*GrpcHooker, error) {
	endpoint, _ := reg.Extra["endpoint"].(string)
	if endpoint == "" {
		return nil, fmt.Errorf("gRPC endpoint 未配置")
	}

	return &GrpcHooker{
		reg:      reg,
		endpoint: endpoint,
	}, nil
}

// BeforeSessionMessage SessionMessage 运行前钩子
func (g *GrpcHooker) BeforeSessionMessage(ctx *hookers.UserSessionContext) error {
	return g.executeHook(hookers.HookTriggerBeforeSessionMessage, ctx)
}

// AfterSessionMessage SessionMessage 运行后钩子
// fire-and-forget，忽略错误
func (g *GrpcHooker) AfterSessionMessage(ctx *hookers.UserSessionContext) {
	_ = g.executeHook(hookers.HookTriggerAfterSessionMessage, ctx)
}

// BeforeTool 工具调用前钩子
func (g *GrpcHooker) BeforeTool(toolCtx *hookers.HookToolCallContext) error {
	return g.executeHook(hookers.HookTriggerBeforeTool, toolCtx)
}

// AfterTool 工具调用后钩子
// fire-and-forget，忽略错误
func (g *GrpcHooker) AfterTool(toolCtx *hookers.HookToolCallContext, result string) {
	toolCtx.Result = result
	_ = g.executeHook(hookers.HookTriggerAfterTool, toolCtx)
}

// executeHook 执行 gRPC 钩子调用
// TODO: 待 gRPC proto 定义完成后，替换为实际的 gRPC 调用
func (g *GrpcHooker) executeHook(triggerType hookers.HookTriggerType, data interface{}) error {
	// TODO: 实现 gRPC 调用
	// 暂时序列化数据用于调试
	_, err := json.Marshal(data)
	if err != nil {
		return fmt.Errorf("序列化数据失败: %w", err)
	}

	// 桩实现：打印日志提示未实现
	fmt.Printf("[GrpcHooker] gRPC 钩子 %s 暂未实现，endpoint: %s, triggerType: %s\n", g.reg.Name, g.endpoint, triggerType)

	return nil
}
