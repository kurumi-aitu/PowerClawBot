package main

import (
	"fmt"
	"os"
	"os/signal"
	"power-claw-bot/gateway/routes"
	"syscall"

	serverids "power-claw-bot/common/serverIds"
)

func main() {
	// 将所有接口实现注入到 ore 容器中。
	registerServices()

	// Resolve ILogger via serverids getters.
	log := serverids.GetLogger()

	// Register a callback to also print log messages to stdout.
	log.RegisterCallback(func(message string) {
		fmt.Println(message)
	})

	log.Info("[Gateway] service starting...")

	// 初始化所有模块（加载工具、智能体、技能、用户等）
	if err := initializeModules(); err != nil {
		log.Error("模块初始化失败: " + err.Error())
		os.Exit(1)
	}

	// 创建网关服务器
	server := NewGatewayServer()

	// 初始化页面路由
	if err := server.InitPages(); err != nil {
		log.Error("初始化页面路由失败: " + err.Error())
	}

	// 注册 API 路由
	apiRouter := server.GetEngine().Group("/api")
	routes.RegisterRoutes(apiRouter)

	// 启动服务器
	go func() {
		if err := server.Start(); err != nil {
			log.Error("服务器启动失败: " + err.Error())
			os.Exit(1)
		}
	}()

	log.Info("Gateway service started successfully")

	// Set up graceful shutdown on OS signals.
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)

	// 等待信号
	sig := <-sigChan
	log.Info("Received signal: " + sig.String())
	log.Info("Gateway service shutting down...")

	// 关闭所有模块（停止钩子子进程等）
	shutdownModules()

	// 优雅关闭服务器
	if err := server.Stop(); err != nil {
		log.Error("服务器关闭失败: " + err.Error())
	}

	log.Info("Gateway service stopped")
}
