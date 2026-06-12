package hookers

import (
	"context"
	"fmt"
	"time"

	"power-claw-bot/common/interfaces"
	hookproto "power-claw-bot/hookers/proto"
)

// TenantGrpcHooker 租户 gRPC 钩子实现
// 通过组合 BaseGrpcHooker 复用公共代码，实现 ITenantHooker 接口
type TenantGrpcHooker struct {
	BaseGrpcHooker
}

// NewTenantGrpcHooker 创建租户 gRPC 钩子实例
func NewTenantGrpcHooker(reg *HookRegistration, logger interfaces.ILogger) *TenantGrpcHooker {
	return &TenantGrpcHooker{
		BaseGrpcHooker: NewBaseGrpcHooker(reg, logger),
	}
}

// Authenticate 通过 token 去租户系统进行认证，返回用户信息
func (h *TenantGrpcHooker) Authenticate(token string, userInfo interfaces.IUser) (interfaces.IUser, error) {
	client, ready := h.GetClient()
	if !ready {
		return interfaces.IUser{}, fmt.Errorf(h.GetErrorMessage())
	}

	// 构建请求
	req := &hookproto.AuthenticateRequest{
		Token: token,
	}

	// 传递用户信息给钩子（即使只有 TenantId）
	if userInfo.Id != "" || userInfo.TenantId != "" {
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
	resp, err := client.ExecuteTenantHook(timeoutCtx, &hookproto.ExecuteTenantHookRequest{
		Method:      "Authenticate",
		AuthRequest: req,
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
