// tenant_login_grpc 是一个 gRPC 类型的钩子服务
// 用于验证租户平台的 token 并返回用户信息
//
// 通过 gRPC 提供以下钩子方法：
//   - Authenticate: 验证租户 token 并返回用户信息
//
// 配置来源：hook.yaml extra 字段（优先）或环境变量
//
//	LISTEN_ADDR - 监听地址（默认 :50052）
//	BASE_URL    - 租户平台 API 地址
package main

import (
	"log"
	"net"

	hookproto "power-claw-bot/hookers/message_hooks/proto"

	"google.golang.org/grpc"
)

func main() {
	// 加载配置
	cfg, err := LoadConfig()
	if err != nil {
		log.Fatalf("加载配置失败: %v", err)
	}

	// 创建 gRPC 服务器
	listener, err := net.Listen("tcp", cfg.ListenAddr)
	if err != nil {
		log.Fatalf("监听失败: %v", err)
	}

	// 使用 JSON 编解码器（已在 proto 包 init 中注册）
	server := grpc.NewServer()

	// 注册租户钩子服务
	service := NewTenantHookServiceImpl(cfg)
	hookproto.RegisterTenantHookServiceServer(server, service)

	log.Printf("Tenant Hook gRPC 服务启动，监听地址: %s", cfg.ListenAddr)
	log.Printf("租户平台: %s", cfg.BaseUrl)

	if err := server.Serve(listener); err != nil {
		log.Fatalf("服务启动失败: %v", err)
	}
}
