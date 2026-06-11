package hookers

import (
	"context"
	"fmt"
	"time"

	"power-claw-bot/common/interfaces"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

// TenantHookManager 租户钩子管理器实现
// 通过 gRPC 调用 tenant_login_grpc 钩子服务进行租户认证
type TenantHookManager struct {
	conn   *grpc.ClientConn
	client hookproto.TenantHookServiceClient
}

// NewTenantHookManager 创建租户钩子管理器
// 从配置中获取 gRPC 端点并建立连接
func NewTenantHookManager(endpoint string) (*TenantHookManager, error) {
	if endpoint == "" {
		return nil, fmt.Errorf("租户钩子 gRPC endpoint 未配置")
	}

	// 建立 gRPC 连接（使用 JSON 编解码器，与服务端一致）
	conn, err := grpc.NewClient(
		endpoint,
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithDefaultCallOptions(grpc.ForceCodec(hookproto.JSONCodec{})),
	)
	if err != nil {
		return nil, fmt.Errorf("连接租户钩子 gRPC 服务 %s 失败: %w", endpoint, err)
	}

	client := hookproto.NewTenantHookServiceClient(conn)

	return &TenantHookManager{
		conn:   conn,
		client: client,
	}, nil
}

// Authenticate 通过 token 去租户系统进行认证，返回用户信息
func (m *TenantHookManager) Authenticate(token string, userInfo interfaces.IUser) (interfaces.IUser, error) {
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

	// 调用 gRPC 服务
	resp, err := m.client.Authenticate(timeoutCtx, req)
	if err != nil {
		return interfaces.IUser{}, fmt.Errorf("gRPC 调用失败: %w", err)
	}

	if !resp.Success {
		return interfaces.IUser{}, fmt.Errorf("认证失败: %s", resp.Error)
	}

	if resp.User == nil {
		return interfaces.IUser{}, fmt.Errorf("认证响应中用户信息为空")
	}

	// 转换为 IUser
	user := interfaces.IUser{
		Id:        resp.User.Id,
		Username:  resp.User.Username,
		Role:      resp.User.Role,
		IsEnabled: resp.User.IsEnabled,
		TenantId:  resp.User.TenantId,
	}

	return user, nil
}

// Close 关闭 gRPC 连接
func (m *TenantHookManager) Close() error {
	if m.conn != nil {
		return m.conn.Close()
	}
	return nil
}
