package main

import (
	"fmt"
	"os"
	"os/signal"
	"syscall"

	serverids "power-claw-bot/common/serverIds"
)

func main() {
	// 注册所有服务（依赖注入）
	registerServices()

	// 获取日志记录器
	log := serverids.GetLogger()

	// 注册日志回调，同时输出到标准输出
	log.RegisterCallback(func(message string) {
		fmt.Println(message)
	})

	log.Info("[CodingAgentGateway] 服务启动中...")

	// 初始化模块（启动心跳和重发 worker）
	if err := initializeModules(); err != nil {
		log.Error("模块初始化失败: " + err.Error())
		os.Exit(1)
	}

	// 创建网关服务器
	server := NewGatewayServer()

	// 注册 API 路由
	server.RegisterRoutes()

	// 启动服务器
	go func() {
		if err := server.Start(); err != nil {
			log.Error("服务器启动失败: " + err.Error())
			os.Exit(1)
		}
	}()

	log.Info("[CodingAgentGateway] 服务启动成功")

	// 设置优雅关闭
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)

	// 等待信号
	sig := <-sigChan
	log.Info("收到信号: " + sig.String())
	log.Info("[CodingAgentGateway] 正在关闭服务...")

	// 关闭模块
	shutdownModules()

	// 关闭服务器
	if err := server.Stop(); err != nil {
		log.Error("服务器关闭失败: " + err.Error())
	}

	log.Info("[CodingAgentGateway] 服务已停止")
}
