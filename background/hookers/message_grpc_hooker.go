package hookers

import (
	"context"
	"fmt"
	"time"

	"power-claw-bot/common/interfaces"
	hookproto "power-claw-bot/hookers/proto"
)

// MessageGrpcHooker 消息 gRPC 钩子实现
// 通过组合 BaseGrpcHooker 复用公共代码，实现 IMessageHooker 接口
type MessageGrpcHooker struct {
	BaseGrpcHooker
}

// NewMessageGrpcHooker 创建消息 gRPC 钩子实例
func NewMessageGrpcHooker(reg *HookRegistration, logger interfaces.ILogger) *MessageGrpcHooker {
	return &MessageGrpcHooker{
		BaseGrpcHooker: NewBaseGrpcHooker(reg, logger),
	}
}

// toProtoUserSessionContext 将内部 UserSessionContext 转换为 proto 类型
func toProtoUserSessionContext(ctx *UserSessionContext) *hookproto.UserSessionContext {
	return &hookproto.UserSessionContext{
		SessionId:   ctx.SessionId,
		Title:       ctx.Title,
		Message:     ctx.Message,
		TokensUsage: ctx.TokensUsage,
		User: hookproto.User{
			Id:       ctx.User.Id,
			Username: ctx.User.Username,
			Role:     ctx.User.Role,
			TenantId: ctx.User.TenantId,
		},
	}
}

// toProtoToolCallContext 将内部 HookToolCallContext 转换为 proto 类型
func toProtoToolCallContext(toolCtx *HookToolCallContext, result string) *hookproto.HookToolCallContext {
	return &hookproto.HookToolCallContext{
		ToolName:  toolCtx.ToolName,
		Args:      toolCtx.Args,
		Result:    result,
		SessionId: toolCtx.SessionId,
		Title:     toolCtx.Title,
	}
}

// BeforeSessionMessage SessionMessage 运行前钩子
func (h *MessageGrpcHooker) BeforeSessionMessage(ctx *UserSessionContext) error {
	client, ready := h.GetClient()
	if !ready {
		return fmt.Errorf(h.GetErrorMessage())
	}

	protoCtx := toProtoUserSessionContext(ctx)

	resp, err := client.ExecuteMessageHook(context.Background(), &hookproto.ExecuteMessageHookRequest{
		Method:         "BeforeSessionMessage",
		SessionContext: protoCtx,
	})
	if err != nil {
		return fmt.Errorf("gRPC 调用失败: %w", err)
	}

	if resp.Result != nil && resp.Result.Error != "" {
		return fmt.Errorf(resp.Result.Error)
	}

	return nil
}

// AfterSessionMessage SessionMessage 运行后钩子
func (h *MessageGrpcHooker) AfterSessionMessage(ctx *UserSessionContext) {
	client, ready := h.GetClient()
	if !ready {
		return
	}

	protoCtx := toProtoUserSessionContext(ctx)

	// 使用超时上下文，避免阻塞主流程
	timeoutCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// fire-and-forget
	_, _ = client.ExecuteMessageHook(timeoutCtx, &hookproto.ExecuteMessageHookRequest{
		Method:         "AfterSessionMessage",
		SessionContext: protoCtx,
	})
}

// BeforeTool 工具调用前钩子
func (h *MessageGrpcHooker) BeforeTool(toolCtx *HookToolCallContext) error {
	client, ready := h.GetClient()
	if !ready {
		return fmt.Errorf(h.GetErrorMessage())
	}

	protoToolCtx := toProtoToolCallContext(toolCtx, toolCtx.Result)

	resp, err := client.ExecuteMessageHook(context.Background(), &hookproto.ExecuteMessageHookRequest{
		Method:      "BeforeTool",
		ToolContext: protoToolCtx,
	})
	if err != nil {
		return fmt.Errorf("gRPC 调用失败: %w", err)
	}

	if resp.Result != nil && resp.Result.Error != "" {
		return fmt.Errorf(resp.Result.Error)
	}

	return nil
}

// AfterTool 工具调用后钩子
func (h *MessageGrpcHooker) AfterTool(toolCtx *HookToolCallContext, result string) {
	client, ready := h.GetClient()
	if !ready {
		return
	}

	protoToolCtx := toProtoToolCallContext(toolCtx, result)

	// 使用超时上下文，避免阻塞主流程
	timeoutCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// fire-and-forget
	_, _ = client.ExecuteMessageHook(timeoutCtx, &hookproto.ExecuteMessageHookRequest{
		Method:      "AfterTool",
		ToolContext: protoToolCtx,
	})
}
