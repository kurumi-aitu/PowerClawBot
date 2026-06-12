package hookers

import (
	"context"
	"fmt"
	"sync"
	"time"

	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

// MessageGrpcHook 消息钩子 gRPC 实现
// 支持延迟绑定连接：启动时创建实例，客户端连接后绑定连接
type MessageGrpcHook struct {
	id           string
	hookCategory HookCategory
	name         string
	mu           sync.RWMutex
	conn         *grpc.ClientConn
	client       hookproto.HookExecutorClient
	ready        bool
	connectedAt  time.Time
}

// NewMessageGrpcHook 创建消息 gRPC 钩子实例（无连接状态）
func NewMessageGrpcHook(id string, hookCategory string, name string) *MessageGrpcHook {
	return &MessageGrpcHook{
		id:           id,
		hookCategory: HookCategory(hookCategory),
		name:         name,
		ready:        false,
	}
}

// SetConnection 设置客户端连接
func (h *MessageGrpcHook) SetConnection(conn *grpc.ClientConn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.conn = conn
	h.client = hookproto.NewHookExecutorClient(conn)
	h.ready = true
	h.connectedAt = time.Now()
}

// IsReady 是否已就绪（已绑定连接）
func (h *MessageGrpcHook) IsReady() bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.ready
}

// GetId 获取钩子标识
func (h *MessageGrpcHook) GetId() string {
	return h.id
}

// GetHookCategory 获取钩子分类
func (h *MessageGrpcHook) GetHookCategory() HookCategory {
	return h.hookCategory
}

// GetName 获取钩子名称
func (h *MessageGrpcHook) GetName() string {
	return h.name
}

// GetConnectedAt 获取连接时间
func (h *MessageGrpcHook) GetConnectedAt() time.Time {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.connectedAt
}

// GetErrorMessage 获取错误信息
// 格式: <id>_<hookcategory>_<name> 未连接
func (h *MessageGrpcHook) GetErrorMessage() string {
	return fmt.Sprintf("%s_%s_%s 未连接", h.id, h.hookCategory, h.name)
}

// BeforeSessionMessage SessionMessage 运行前钩子
func (h *MessageGrpcHook) BeforeSessionMessage(ctx *UserSessionContext) error {
	if !h.IsReady() {
		return fmt.Errorf(h.GetErrorMessage())
	}

	// 转换为 proto 类型
	protoCtx := &hookproto.UserSessionContext{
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

	// 通过连接调用客户端
	resp, err := h.client.ExecuteMessageHook(context.Background(), &hookproto.ExecuteMessageHookRequest{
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
func (h *MessageGrpcHook) AfterSessionMessage(ctx *UserSessionContext) {
	if !h.IsReady() {
		return
	}

	// 转换为 proto 类型
	protoCtx := &hookproto.UserSessionContext{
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

	// 使用超时上下文，避免阻塞主流程
	timeoutCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// 通过连接调用客户端（fire-and-forget）
	_, _ = h.client.ExecuteMessageHook(timeoutCtx, &hookproto.ExecuteMessageHookRequest{
		Method:         "AfterSessionMessage",
		SessionContext: protoCtx,
	})
}

// BeforeTool 工具调用前钩子
func (h *MessageGrpcHook) BeforeTool(toolCtx *HookToolCallContext) error {
	if !h.IsReady() {
		return fmt.Errorf(h.GetErrorMessage())
	}

	// 转换为 proto 类型
	protoToolCtx := &hookproto.HookToolCallContext{
		ToolName:  toolCtx.ToolName,
		Args:      toolCtx.Args,
		Result:    toolCtx.Result,
		SessionId: toolCtx.SessionId,
		Title:     toolCtx.Title,
	}

	// 通过连接调用客户端
	resp, err := h.client.ExecuteMessageHook(context.Background(), &hookproto.ExecuteMessageHookRequest{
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
func (h *MessageGrpcHook) AfterTool(toolCtx *HookToolCallContext, result string) {
	if !h.IsReady() {
		return
	}

	// 转换为 proto 类型
	protoToolCtx := &hookproto.HookToolCallContext{
		ToolName:  toolCtx.ToolName,
		Args:      toolCtx.Args,
		Result:    result,
		SessionId: toolCtx.SessionId,
		Title:     toolCtx.Title,
	}

	// 使用超时上下文，避免阻塞主流程
	timeoutCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// 通过连接调用客户端（fire-and-forget）
	_, _ = h.client.ExecuteMessageHook(timeoutCtx, &hookproto.ExecuteMessageHookRequest{
		Method:      "AfterTool",
		ToolContext: protoToolCtx,
	})
}
