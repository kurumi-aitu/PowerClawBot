package impls

import (
	"context"
	"fmt"
	"time"

	"power-claw-bot/hookers"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

// GrpcHooker gRPC 钩子实现
// 通过 gRPC 调用远程钩子服务
type GrpcHooker struct {
	reg    *hookers.HookRegistration
	conn   *grpc.ClientConn
	client hookproto.HookServiceClient
}

func init() {
	hookers.RegisterHookFactory(hookers.HookTypeGrpc, func(reg *hookers.HookRegistration) (hookers.IHooker, error) {
		return NewGrpcHooker(reg)
	})
}

// NewGrpcHooker 创建 gRPC 钩子实例
// 从 Extra["endpoint"] 获取 gRPC 服务地址并建立连接
func NewGrpcHooker(reg *hookers.HookRegistration) (*GrpcHooker, error) {
	endpoint, _ := reg.Extra["endpoint"].(string)
	if endpoint == "" {
		return nil, fmt.Errorf("gRPC endpoint 未配置")
	}

	// 建立 gRPC 连接（使用 JSON 编解码器，与服务端一致）
	conn, err := grpc.NewClient(
		endpoint,
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithDefaultCallOptions(grpc.ForceCodec(hookproto.JSONCodec{})),
	)
	if err != nil {
		return nil, fmt.Errorf("连接 gRPC 服务 %s 失败: %w", endpoint, err)
	}

	client := hookproto.NewHookServiceClient(conn)

	return &GrpcHooker{
		reg:    reg,
		conn:   conn,
		client: client,
	}, nil
}

// BeforeSessionMessage SessionMessage 运行前钩子
func (g *GrpcHooker) BeforeSessionMessage(ctx *hookers.UserSessionContext) error {
	req := g.toProtoSessionContext(ctx)

	resp, err := g.client.BeforeSessionMessage(context.Background(), req)
	if err != nil {
		return fmt.Errorf("gRPC 调用失败: %w", err)
	}

	if resp.Error != "" {
		return fmt.Errorf("%s", resp.Error)
	}

	return nil
}

// AfterSessionMessage SessionMessage 运行后钩子
// fire-and-forget，忽略错误
func (g *GrpcHooker) AfterSessionMessage(ctx *hookers.UserSessionContext) {
	req := g.toProtoSessionContext(ctx)

	// 使用超时上下文，避免阻塞主流程
	timeoutCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	_, _ = g.client.AfterSessionMessage(timeoutCtx, req)
}

// BeforeTool 工具调用前钩子
func (g *GrpcHooker) BeforeTool(toolCtx *hookers.HookToolCallContext) error {
	req := g.toProtoToolContext(toolCtx)

	resp, err := g.client.BeforeTool(context.Background(), req)
	if err != nil {
		return fmt.Errorf("gRPC 调用失败: %w", err)
	}

	if resp.Error != "" {
		return fmt.Errorf("%s", resp.Error)
	}

	return nil
}

// AfterTool 工具调用后钩子
// fire-and-forget，忽略错误
func (g *GrpcHooker) AfterTool(toolCtx *hookers.HookToolCallContext, result string) {
	req := g.toProtoToolContext(toolCtx)
	req.Result = result

	timeoutCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	_, _ = g.client.AfterTool(timeoutCtx, req)
}

// Close 关闭 gRPC 连接
func (g *GrpcHooker) Close() error {
	if g.conn != nil {
		return g.conn.Close()
	}
	return nil
}

// toProtoSessionContext 将内部类型转换为 proto 类型
func (g *GrpcHooker) toProtoSessionContext(ctx *hookers.UserSessionContext) *hookproto.UserSessionContext {
	return &hookproto.UserSessionContext{
		User: hookproto.User{
			Id:           ctx.User.Id,
			Username:     ctx.User.Username,
			PasswordHash: ctx.User.PasswordHash,
			Role:         ctx.User.Role,
			CreatedAt:    ctx.User.CreatedAt,
			UpdatedAt:    ctx.User.UpdatedAt,
			IsEnabled:    ctx.User.IsEnabled,
			LastLoginAt:  ctx.User.LastLoginAt,
			Agent:        ctx.User.Agent,
			AgentType:    ctx.User.AgentType,
			TenantId:     ctx.User.TenantId,
		},
		Message:     ctx.Message,
		SessionId:   ctx.SessionId,
		Title:       ctx.Title,
		TokensUsage: ctx.TokensUsage,
	}
}

// toProtoToolContext 将内部类型转换为 proto 类型
func (g *GrpcHooker) toProtoToolContext(toolCtx *hookers.HookToolCallContext) *hookproto.HookToolCallContext {
	return &hookproto.HookToolCallContext{
		ToolName:  toolCtx.ToolName,
		Args:      toolCtx.Args,
		Result:    toolCtx.Result,
		SessionId: toolCtx.SessionId,
		Title:     toolCtx.Title,
	}
}
