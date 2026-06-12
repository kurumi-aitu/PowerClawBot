package hookers

import (
	"context"
	"fmt"
	"sync"
	"time"

	"power-claw-bot/common/interfaces"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

// TenantGrpcHook 租户钩子 gRPC 实现
// 支持延迟绑定连接：启动时创建实例，客户端连接后绑定连接
type TenantGrpcHook struct {
	id           string
	hookCategory HookCategory
	name         string
	mu           sync.RWMutex
	conn         *grpc.ClientConn
	client       hookproto.HookExecutorClient
	ready        bool
	connectedAt  time.Time
}

// NewTenantGrpcHook 创建租户 gRPC 钩子实例（无连接状态）
func NewTenantGrpcHook(id string, hookCategory string, name string) *TenantGrpcHook {
	return &TenantGrpcHook{
		id:           id,
		hookCategory: HookCategory(hookCategory),
		name:         name,
		ready:        false,
	}
}

// BeforeSessionMessage SessionMessage 运行前钩子（租户钩子不处理，直接放行）
func (h *TenantGrpcHook) BeforeSessionMessage(ctx *UserSessionContext) error {
	return nil
}

// AfterSessionMessage SessionMessage 运行后钩子（租户钩子不处理，直接放行）
func (h *TenantGrpcHook) AfterSessionMessage(ctx *UserSessionContext) {
}

// BeforeTool 工具调用前钩子（租户钩子不处理，直接放行）
func (h *TenantGrpcHook) BeforeTool(toolCtx *HookToolCallContext) error {
	return nil
}

// AfterTool 工具调用后钩子（租户钩子不处理，直接放行）
func (h *TenantGrpcHook) AfterTool(toolCtx *HookToolCallContext, result string) {
}

// SetConnection 设置客户端连接
func (h *TenantGrpcHook) SetConnection(conn *grpc.ClientConn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.conn = conn
	h.client = hookproto.NewHookExecutorClient(conn)
	h.ready = true
	h.connectedAt = time.Now()
}

// IsReady 是否已就绪（已绑定连接）
func (h *TenantGrpcHook) IsReady() bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.ready
}

// GetId 获取钩子标识
func (h *TenantGrpcHook) GetId() string {
	return h.id
}

// GetHookCategory 获取钩子分类
func (h *TenantGrpcHook) GetHookCategory() HookCategory {
	return h.hookCategory
}

// GetName 获取钩子名称
func (h *TenantGrpcHook) GetName() string {
	return h.name
}

// GetConnectedAt 获取连接时间
func (h *TenantGrpcHook) GetConnectedAt() time.Time {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.connectedAt
}

// GetErrorMessage 获取错误信息
// 格式: <id>_<hookcategory>_<name> 未连接
func (h *TenantGrpcHook) GetErrorMessage() string {
	return fmt.Sprintf("%s_%s_%s 未连接", h.id, h.hookCategory, h.name)
}

// Authenticate 通过 token 去租户系统进行认证，返回用户信息
func (h *TenantGrpcHook) Authenticate(token string, userInfo interfaces.IUser) (interfaces.IUser, error) {
	if !h.IsReady() {
		return interfaces.IUser{}, fmt.Errorf(h.GetErrorMessage())
	}

	// 构建请求
	req := &hookproto.AuthenticateRequest{
		Token: token,
	}

	// 如果有现有用户信息，传递给钩子
	if userInfo.Id != "" {
		req.User = &hookproto.User{
			Id:       userInfo.Id,
			Username: userInfo.Username,
			Role:     userInfo.Role,
			TenantId: userInfo.TenantId,
		}
	}

	// 使用超时上下文
	timeoutCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// 通过连接调用客户端
	resp, err := h.client.ExecuteTenantHook(timeoutCtx, &hookproto.ExecuteTenantHookRequest{
		Method:       "Authenticate",
		AuthRequest:  req,
	})
	if err != nil {
		return interfaces.IUser{}, fmt.Errorf("gRPC 调用失败: %w", err)
	}

	if resp.Result == nil || !resp.Result.Success {
		errorMsg := "认证失败"
		if resp.Result != nil && resp.Result.Error != "" {
			errorMsg = resp.Result.Error
		}
		return interfaces.IUser{}, fmt.Errorf(errorMsg)
	}

	if resp.Result.User == nil {
		return interfaces.IUser{}, fmt.Errorf("认证响应中用户信息为空")
	}

	// 转换为 IUser
	user := interfaces.IUser{
		Id:        resp.Result.User.Id,
		Username:  resp.Result.User.Username,
		Role:      resp.Result.User.Role,
		IsEnabled: resp.Result.User.IsEnabled,
		TenantId:  resp.Result.User.TenantId,
	}

	return user, nil
}
