// token_usage_grpc 是一个 gRPC 类型的钩子服务
// 用于与租户平台交互，提供余额检查和 token 用量消耗功能
//
// 通过 gRPC 提供以下钩子方法：
//   - BeforeSessionMessage: 检查余额
//   - AfterSessionMessage: 提交用量消耗
//   - BeforeTool / AfterTool: 不处理，直接放行
//
// 配置来源：hook.yaml extra 字段（优先）或环境变量
//   LISTEN_ADDR  - 监听地址（默认 :50051）
//   BASE_URL     - 租户平台 API 地址
//   TENANT_ID    - 租户 ID
//   COMPONENT_ID - 组件 ID（同时作为 Platform-Id）
//   SECRET_KEY   - RSA 私钥 PEM
package main

import (
	"log"
	"net"

	hookproto "power-claw-bot/hookers/proto"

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

	// 注册钩子服务
	service := NewHookServiceImpl(cfg)
	hookproto.RegisterHookServiceServer(server, service)

	log.Printf("Hook gRPC 服务启动，监听地址: %s", cfg.ListenAddr)
	log.Printf("租户平台: %s", cfg.BaseUrl)
	log.Printf("租户 ID: %s", cfg.TenantId)
	log.Printf("组件 ID: %s", cfg.ComponentId)

	if err := server.Serve(listener); err != nil {
		log.Fatalf("服务启动失败: %v", err)
	}
}
