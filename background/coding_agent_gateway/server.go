package main

import (
	"fmt"
	"net/http"
	"power-claw-bot/coding_agent_gateway/gateway"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

// GatewayServer coding agent 网关服务器
type GatewayServer struct {
	// Gin 引擎
	engine *gin.Engine
	// HTTP 服务器
	httpServer *http.Server
}

// NewGatewayServer 创建网关服务器实例
func NewGatewayServer() *GatewayServer {
	logger := serverids.GetLogger()

	// 设置 Gin 模式
	gin.SetMode(gin.ReleaseMode)

	engine := gin.New()

	// 启用自动重定向尾部斜杠
	engine.RedirectTrailingSlash = true

	server := &GatewayServer{
		engine: engine,
	}

	// 设置中间件
	server.setupMiddlewares(logger)

	return server
}

// setupMiddlewares 设置中间件
func (s *GatewayServer) setupMiddlewares(logger interfaces.ILogger) {
	// 错误恢复 - 必须最先注册
	s.engine.Use(gin.Recovery())

	// 请求日志
	s.engine.Use(func(c *gin.Context) {
		if logger != nil {
			logger.Debug(fmt.Sprintf("[CodingAgentGateway] %s %s", c.Request.Method, c.Request.URL.Path))
		}
		c.Next()
	})

	// CORS 跨域支持
	if appConfig.CorsEnabled {
		logger.Info("[CodingAgentGateway] CORS 跨域支持已启用")
		s.engine.Use(cors.New(cors.Config{
			AllowAllOrigins: true,
			AllowMethods:    []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
			AllowHeaders:    []string{"Origin", "Content-Type", "Authorization", "Accept", "X-Requested-With"},
			ExposeHeaders:   []string{"Content-Length"},
			MaxAge:          12 * time.Hour,
		}))
	}

	// 允许 iframe 嵌入（用于预览功能）
	s.engine.Use(func(c *gin.Context) {
		c.Header("X-Frame-Options", "ALLOWALL")
		c.Header("Content-Security-Policy", "frame-ancestors *")
		c.Next()
	})
}

// RegisterRoutes 注册 API 路由
func (s *GatewayServer) RegisterRoutes() {
	logger := serverids.GetLogger()

	// 注册静态文件预览服务路由
	previewService.RegisterRoutes(s.engine)

	apiRouter := s.engine.Group("/api")
	gateway.RegisterCodingAgentRoutes(apiRouter, logger, gitService, sessionService, templateService, userService, previewService)

	// 健康检查端点
	apiRouter.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{
			"success":   true,
			"message":   "coding agent 网关服务正在运行",
			"timestamp": time.Now().Format(time.RFC3339),
		})
	})
}

// GetEngine 获取 Gin 引擎
func (s *GatewayServer) GetEngine() *gin.Engine {
	return s.engine
}

// Start 启动服务器
func (s *GatewayServer) Start() error {
	addr := fmt.Sprintf("%s:%d", appConfig.Host, appConfig.Port)
	s.httpServer = &http.Server{
		Addr:    addr,
		Handler: s.engine,
	}

	logger := serverids.GetLogger()
	logger.Info(fmt.Sprintf("[CodingAgentGateway] HTTP 服务器已启动: http://%s", addr))

	return s.httpServer.ListenAndServe()
}

// Stop 停止服务器
func (s *GatewayServer) Stop() error {
	logger := serverids.GetLogger()
	logger.Info("[CodingAgentGateway] 正在停止服务器...")
	return s.httpServer.Close()
}
