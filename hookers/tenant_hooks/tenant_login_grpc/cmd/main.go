package main

import (
	"fmt"
	"log"
	"net"
	"os"
	"os/signal"
	"syscall"

	tenantlogin "power-claw-bot/hookers/tenant_hooks/tenant_login_grpc"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

func main() {
	// 加载配置
	cfg, err := tenantlogin.LoadConfig()
	if err != nil {
		log.Fatalf("加载配置失败: %v", err)
	}

	// 创建 gRPC 服务器
	listener, err := net.Listen("tcp", cfg.ListenAddr)
	if err != nil {
		log.Fatalf("监听失败: %v", err)
	}

	// 使用 JSON 编解码器
	server := grpc.NewServer()

	// 注册 TenantHookService
	service := tenantlogin.NewTenantHookServiceImpl(&tenantlogin.Config{
		BaseUrl: cfg.BaseUrl,
	})
	hookproto.RegisterTenantHookServiceServer(server, service)

	log.Printf("[tenant_login_grpc] 服务启动，监听地址: %s", cfg.ListenAddr)
	log.Printf("[tenant_login_grpc] 租户平台: %s", cfg.BaseUrl)

	// 优雅关闭
	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh
		log.Println("[tenant_login_grpc] 收到关闭信号，正在停止...")
		server.GracefulStop()
	}()

	// 启动服务
	if err := server.Serve(listener); err != nil {
		fmt.Printf("[tenant_login_grpc] 服务异常: %v\n", err)
		os.Exit(1)
	}
}
