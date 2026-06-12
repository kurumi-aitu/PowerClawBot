package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"

	tokenusage "power-claw-bot/hookers/message_hooks/token_usage_grpc"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

const (
	// 客户端标识
	clientId       = "token_usage"
	clientCategory = "message"
	clientName     = "token_usage_grpc"
)

func main() {
	// 加载配置
	cfg, err := tokenusage.LoadConfig()
	if err != nil {
		log.Fatalf("加载配置失败: %v", err)
	}

	// 连接到服务端（background/hookers）
	serverAddr := os.Getenv("HOOK_SERVER_ADDR")
	if serverAddr == "" {
		serverAddr = "localhost:50051"
	}

	log.Printf("[token_usage_grpc] 连接到服务端: %s", serverAddr)

	conn, err := grpc.NewClient(
		serverAddr,
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithDefaultCallOptions(grpc.ForceCodec(hookproto.JSONCodec{})),
	)
	if err != nil {
		log.Fatalf("连接服务端失败: %v", err)
	}
	defer conn.Close()

	// 注册到服务端
	registryClient := hookproto.NewHookRegistryClient(conn)
	stream, err := registryClient.Register(context.Background())
	if err != nil {
		log.Fatalf("注册失败: %v", err)
	}

	// 发送注册信息
	err = stream.Send(&hookproto.RegisterRequest{
		Id:           clientId,
		HookCategory: clientCategory,
		Name:         clientName,
	})
	if err != nil {
		log.Fatalf("发送注册信息失败: %v", err)
	}

	// 接收注册响应
	resp, err := stream.Recv()
	if err != nil {
		log.Fatalf("接收注册响应失败: %v", err)
	}

	if !resp.Success {
		log.Fatalf("注册失败: %s", resp.Error)
	}

	log.Printf("[token_usage_grpc] 注册成功")

	// 启动本地 gRPC 服务器，等待服务端调用
	localServer := grpc.NewServer()

	// 创建服务实现
	service := tokenusage.NewHookServiceImpl(&tokenusage.Config{
		BaseUrl:    cfg.BaseUrl,
		PlatformId: cfg.PlatformId,
		TenantId:   cfg.TenantId,
		SecretKey:  cfg.SecretKey,
	})

	// 注册 HookExecutor 服务
	hookExecutor := NewHookExecutorImpl(service)
	hookproto.RegisterHookExecutorServer(localServer, hookExecutor)

	log.Printf("[token_usage_grpc] 本地服务启动，等待服务端调用")

	// 优雅关闭
	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh
		log.Println("[token_usage_grpc] 收到关闭信号，正在停止...")
		localServer.GracefulStop()
	}()

	// 保持连接
	// 注意：这里不需要监听本地端口，因为服务端会通过已建立的连接调用客户端
	// 但为了保持进程运行，我们需要阻塞
	select {}
}

// HookExecutorImpl HookExecutor 服务实现
type HookExecutorImpl struct {
	hookproto.HookExecutorServer
	service *tokenusage.HookServiceImpl
}

// NewHookExecutorImpl 创建 HookExecutor 实现
func NewHookExecutorImpl(service *tokenusage.HookServiceImpl) *HookExecutorImpl {
	return &HookExecutorImpl{service: service}
}

// GetInfo 获取客户端信息
func (e *HookExecutorImpl) GetInfo(ctx context.Context, req *hookproto.GetInfoRequest) (*hookproto.GetInfoResponse, error) {
	return &hookproto.GetInfoResponse{
		Id:           clientId,
		HookCategory: clientCategory,
		Name:         clientName,
	}, nil
}

// ExecuteMessageHook 执行消息钩子方法
func (e *HookExecutorImpl) ExecuteMessageHook(ctx context.Context, req *hookproto.ExecuteMessageHookRequest) (*hookproto.ExecuteMessageHookResponse, error) {
	var result *hookproto.HookResponse

	switch req.Method {
	case "BeforeSessionMessage":
		resp, err := e.service.BeforeSessionMessage(ctx, req.SessionContext)
		if err != nil {
			return nil, err
		}
		result = resp
	case "AfterSessionMessage":
		resp, err := e.service.AfterSessionMessage(ctx, req.SessionContext)
		if err != nil {
			return nil, err
		}
		result = resp
	case "BeforeTool":
		resp, err := e.service.BeforeTool(ctx, req.ToolContext)
		if err != nil {
			return nil, err
		}
		result = resp
	case "AfterTool":
		resp, err := e.service.AfterTool(ctx, req.ToolContext)
		if err != nil {
			return nil, err
		}
		result = resp
	default:
		return nil, fmt.Errorf("未知方法: %s", req.Method)
	}

	return &hookproto.ExecuteMessageHookResponse{
		Result: result,
	}, nil
}

// ExecuteTenantHook 执行租户钩子方法（消息钩子不处理）
func (e *HookExecutorImpl) ExecuteTenantHook(ctx context.Context, req *hookproto.ExecuteTenantHookRequest) (*hookproto.ExecuteTenantHookResponse, error) {
	return nil, fmt.Errorf("消息钩子不支持租户钩子方法")
}
