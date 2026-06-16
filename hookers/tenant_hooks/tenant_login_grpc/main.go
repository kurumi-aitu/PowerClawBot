package main

import (
	"context"
	"fmt"
	"net"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"

	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

const (
	// 服务端标识
	serverId         = "tenant_login"
	serverHookCategory = "tenant"
	serverHookType   = "grpc"
	serverName       = "tenant_login_grpc"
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

	logger.Info("=== tenant_login_grpc 启动 ===")

	// 加载配置
	cfg, err := LoadConfig()
	if err != nil {
		logger.Error("加载配置失败: %v", err)
		os.Exit(1)
	}
	logger.Info("配置加载成功: listenPort=%d, tenantAuthUrl=%s, adminAuthUrl=%s, platformId=%s", cfg.ListenPort, cfg.TenantAuthUrl, cfg.AdminAuthUrl, cfg.PlatformId)

	// 启动 gRPC 服务器
	listenAddr := fmt.Sprintf(":%d", cfg.ListenPort)
	listener, err := net.Listen("tcp", listenAddr)
	if err != nil {
		logger.Error("监听端口 %s 失败: %v", listenAddr, err)
		os.Exit(1)
	}

	// 创建 gRPC 服务器
	server := grpc.NewServer()

	// 创建服务实现
	service := NewTenantHookServiceImpl(&Config{
		ListenPort:    cfg.ListenPort,
		TenantAuthUrl: cfg.TenantAuthUrl,
		AdminAuthUrl:  cfg.AdminAuthUrl,
		PlatformId:    cfg.PlatformId,
	})

	// 注册 HookExecutor 服务
	executorImpl := NewHookExecutorImpl(service)
	hookproto.RegisterHookExecutorServer(server, executorImpl)

	logger.Info("gRPC 服务器启动，监听地址: %s", listenAddr)

	// 非阻塞启动
	go func() {
		if err := server.Serve(listener); err != nil {
			logger.Error("gRPC 服务器异常退出: %v", err)
		}
	}()

	// 优雅关闭
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	<-sigCh

	logger.Info("收到关闭信号，正在停止...")
	server.GracefulStop()
	logger.Info("服务已停止")
}

// HookExecutorImpl HookExecutor 服务实现
type HookExecutorImpl struct {
	hookproto.HookExecutorServer
	service *TenantHookServiceImpl
}

// NewHookExecutorImpl 创建 HookExecutor 实现
func NewHookExecutorImpl(service *TenantHookServiceImpl) *HookExecutorImpl {
	return &HookExecutorImpl{service: service}
}

// GetInfo 获取服务端信息
func (e *HookExecutorImpl) GetInfo(ctx context.Context, req *hookproto.GetInfoRequest) (*hookproto.GetInfoResponse, error) {
	logger.Debug("GetInfo 被调用")
	return &hookproto.GetInfoResponse{
		Id:           serverId,
		HookCategory: serverHookCategory,
		HookType:     serverHookType,
		Name:         serverName,
	}, nil
}

// ExecuteMessageHook 执行消息钩子方法（租户钩子不处理）
func (e *HookExecutorImpl) ExecuteMessageHook(ctx context.Context, req *hookproto.ExecuteMessageHookRequest) (*hookproto.ExecuteMessageHookResponse, error) {
	logger.Warn("租户钩子不支持消息钩子方法")
	return nil, fmt.Errorf("租户钩子不支持消息钩子方法")
}

// ExecuteTenantHook 执行租户钩子方法
func (e *HookExecutorImpl) ExecuteTenantHook(ctx context.Context, req *hookproto.ExecuteTenantHookRequest) (*hookproto.ExecuteTenantHookResponse, error) {
	logger.Info("ExecuteTenantHook 被调用: method=%s", req.Method)

	var result *hookproto.AuthenticateResponse

	switch req.Method {
	case "Authenticate":
		logger.Debug("处理 Authenticate: token=%s", req.AuthRequest.Token)
		resp, err := e.service.Authenticate(ctx, req.AuthRequest)
		if err != nil {
			logger.Error("Authenticate 执行失败: %v", err)
			return nil, err
		}
		result = resp
		logger.Debug("Authenticate 执行完成: success=%v", resp.Success)
	default:
		logger.Warn("未知方法: %s", req.Method)
		return nil, fmt.Errorf("未知方法: %s", req.Method)
	}

	return &hookproto.ExecuteTenantHookResponse{
		Result: result,
	}, nil
}
