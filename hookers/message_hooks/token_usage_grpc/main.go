package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"

	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

const (
	// 客户端标识
	clientId       = "token_usage"
	clientHookType = "message"
	clientName     = "token_usage_grpc"
)

// 全局日志实例
var logger *hookproto.Logger

func main() {
	// 获取可执行文件所在目录
	execPath, err := os.Executable()
	if err != nil {
		fmt.Fprintf(os.Stderr, "获取可执行文件路径失败: %v\n", err)
		os.Exit(1)
	}
	execDir := filepath.Dir(execPath)

	// 初始化日志（日志文件生成到程序所在目录的 logs 子目录）
	logger = hookproto.NewLogger(filepath.Join(execDir, "logs"))
	defer logger.Close()

	logger.Info("=== token_usage_grpc 启动 ===")

	// 加载配置
	cfg, err := LoadConfig()
	if err != nil {
		logger.Error("加载配置失败: %v", err)
		os.Exit(1)
	}
	logger.Info("配置加载成功: baseUrl=%s, platformId=%s, tenantId=%s", cfg.BaseUrl, cfg.PlatformId, cfg.TenantId)

	// 连接到服务端（background/hookers）
	serverAddr := os.Getenv("HOOK_SERVER_ADDR")
	if serverAddr == "" {
		serverAddr = "localhost:50051"
	}
	logger.Info("连接到服务端: %s", serverAddr)

	conn, err := grpc.NewClient(
		serverAddr,
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithDefaultCallOptions(grpc.ForceCodec(hookproto.JSONCodec{})),
	)
	if err != nil {
		logger.Error("连接服务端失败: %v", err)
		os.Exit(1)
	}
	defer conn.Close()
	logger.Info("gRPC 连接建立成功")

	// 注册到服务端
	registryClient := hookproto.NewHookRegistryClient(conn)
	stream, err := registryClient.Register(context.Background())
	if err != nil {
		logger.Error("注册失败: %v", err)
		os.Exit(1)
	}

	// 发送注册信息
	err = stream.Send(&hookproto.RegisterRequest{
		Id:       clientId,
		HookType: clientHookType,
		Name:     clientName,
	})
	if err != nil {
		logger.Error("发送注册信息失败: %v", err)
		os.Exit(1)
	}
	logger.Info("注册信息已发送: id=%s, hookType=%s, name=%s", clientId, clientHookType, clientName)

	// 接收注册响应
	resp, err := stream.Recv()
	if err != nil {
		logger.Error("接收注册响应失败: %v", err)
		os.Exit(1)
	}

	if !resp.Success {
		logger.Error("注册失败: %s", resp.Error)
		os.Exit(1)
	}

	logger.Info("注册成功")

	// 启动本地 gRPC 服务器，等待服务端调用
	localServer := grpc.NewServer()

	// 创建服务实现
	service := NewHookServiceImpl(&Config{
		BaseUrl:    cfg.BaseUrl,
		PlatformId: cfg.PlatformId,
		TenantId:   cfg.TenantId,
		SecretKey:  cfg.SecretKey,
	})

	// 注册 HookExecutor 服务
	hookExecutor := NewHookExecutorImpl(service)
	hookproto.RegisterHookExecutorServer(localServer, hookExecutor)

	logger.Info("本地服务启动，等待服务端调用")

	// 优雅关闭
	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh
		logger.Info("收到关闭信号，正在停止...")
		localServer.GracefulStop()
		logger.Info("服务已停止")
	}()

	// 保持连接
	// 注意：这里不需要监听本地端口，因为服务端会通过已建立的连接调用客户端
	// 但为了保持进程运行，我们需要阻塞
	select {}
}

// HookExecutorImpl HookExecutor 服务实现
type HookExecutorImpl struct {
	hookproto.HookExecutorServer
	service *HookServiceImpl
}

// NewHookExecutorImpl 创建 HookExecutor 实现
func NewHookExecutorImpl(service *HookServiceImpl) *HookExecutorImpl {
	return &HookExecutorImpl{service: service}
}

// GetInfo 获取客户端信息
func (e *HookExecutorImpl) GetInfo(ctx context.Context, req *hookproto.GetInfoRequest) (*hookproto.GetInfoResponse, error) {
	logger.Debug("GetInfo 被调用")
	return &hookproto.GetInfoResponse{
		Id:       clientId,
		HookType: clientHookType,
		Name:     clientName,
	}, nil
}

// ExecuteMessageHook 执行消息钩子方法
func (e *HookExecutorImpl) ExecuteMessageHook(ctx context.Context, req *hookproto.ExecuteMessageHookRequest) (*hookproto.ExecuteMessageHookResponse, error) {
	logger.Info("ExecuteMessageHook 被调用: method=%s", req.Method)

	var result *hookproto.HookResponse

	switch req.Method {
	case "BeforeSessionMessage":
		logger.Debug("处理 BeforeSessionMessage: sessionId=%s", req.SessionContext.SessionId)
		resp, err := e.service.BeforeSessionMessage(ctx, req.SessionContext)
		if err != nil {
			logger.Error("BeforeSessionMessage 执行失败: %v", err)
			return nil, err
		}
		result = resp
	case "AfterSessionMessage":
		logger.Debug("处理 AfterSessionMessage: sessionId=%s", req.SessionContext.SessionId)
		resp, err := e.service.AfterSessionMessage(ctx, req.SessionContext)
		if err != nil {
			logger.Error("AfterSessionMessage 执行失败: %v", err)
			return nil, err
		}
		result = resp
	case "BeforeTool":
		logger.Debug("处理 BeforeTool: toolName=%s", req.ToolContext.ToolName)
		resp, err := e.service.BeforeTool(ctx, req.ToolContext)
		if err != nil {
			logger.Error("BeforeTool 执行失败: %v", err)
			return nil, err
		}
		result = resp
	case "AfterTool":
		logger.Debug("处理 AfterTool: toolName=%s", req.ToolContext.ToolName)
		resp, err := e.service.AfterTool(ctx, req.ToolContext)
		if err != nil {
			logger.Error("AfterTool 执行失败: %v", err)
			return nil, err
		}
		result = resp
	default:
		logger.Warn("未知方法: %s", req.Method)
		return nil, fmt.Errorf("未知方法: %s", req.Method)
	}

	logger.Debug("ExecuteMessageHook 执行完成: method=%s", req.Method)
	return &hookproto.ExecuteMessageHookResponse{
		Result: result,
	}, nil
}

// ExecuteTenantHook 执行租户钩子方法（消息钩子不处理）
func (e *HookExecutorImpl) ExecuteTenantHook(ctx context.Context, req *hookproto.ExecuteTenantHookRequest) (*hookproto.ExecuteTenantHookResponse, error) {
	logger.Warn("消息钩子不支持租户钩子方法")
	return nil, fmt.Errorf("消息钩子不支持租户钩子方法")
}
