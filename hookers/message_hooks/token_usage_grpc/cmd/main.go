package main

import (
	"fmt"
	"log"
	"net"
	"os"
	"os/signal"
	"syscall"

	tokenusage "power-claw-bot/hookers/message_hooks/token_usage_grpc"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

func main() {
	// 加载配置
	cfg, err := tokenusage.LoadConfig()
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

	// 注册 MessageHookService
	service := tokenusage.NewHookServiceImpl(&tokenusage.Config{
		BaseUrl:    cfg.BaseUrl,
		PlatformId: cfg.PlatformId,
		TenantId:   cfg.TenantId,
		SecretKey:  cfg.SecretKey,
	})
	hookproto.RegisterMessageHookServiceServer(server, service)

	log.Printf("[token_usage_grpc] 服务启动，监听地址: %s", cfg.ListenAddr)
	log.Printf("[token_usage_grpc] 平台: %s, 租户: %s", cfg.PlatformId, cfg.TenantId)

	// 优雅关闭
	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh
		log.Println("[token_usage_grpc] 收到关闭信号，正在停止...")
		server.GracefulStop()
	}()

	// 启动服务
	if err := server.Serve(listener); err != nil {
		fmt.Printf("[token_usage_grpc] 服务异常: %v\n", err)
		os.Exit(1)
	}
}
