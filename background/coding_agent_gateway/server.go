package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/coding_agent_gateway/gateway"
	"power-claw-bot/coding_agent_gateway/serverids"
	"power-claw-bot/common/interfaces"
	"strings"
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

	// 设置静态文件服务
	server.setupStaticFiles(logger)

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

		// 解析允许的来源列表
		allowAllOrigins := true
		var allowOrigins []string
		if appConfig.CorsOrigins != "" {
			for _, origin := range strings.Split(appConfig.CorsOrigins, ",") {
				origin = strings.TrimSpace(origin)
				if origin != "" {
					allowOrigins = append(allowOrigins, origin)
				}
			}
			if len(allowOrigins) > 0 {
				allowAllOrigins = false
				logger.Info(fmt.Sprintf("[CodingAgentGateway] CORS 允许的来源: %v", allowOrigins))
			}
		}

		s.engine.Use(cors.New(cors.Config{
			AllowAllOrigins: allowAllOrigins,
			AllowOrigins:    allowOrigins,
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

// setupStaticFiles 设置静态文件服务
func (s *GatewayServer) setupStaticFiles(logger interfaces.ILogger) {
	// 获取预览服务
	previewSvc := serverids.GetPreviewService()

	// 获取当前可执行文件所在目录
	exePath, err := os.Executable()
	if err != nil {
		if logger != nil {
			logger.Error(fmt.Sprintf("[CodingAgentGateway] 获取可执行文件路径失败: %v", err))
		}
		return
	}
	rootDir := filepath.Dir(exePath)

	// 挂载主前端到 /main/
	mainDistPath := filepath.Join(rootDir, "dist")
	if mountErr := previewSvc.MountMainFrontend(mainDistPath); mountErr != nil {
		if logger != nil {
			logger.Error(fmt.Sprintf("[CodingAgentGateway] 挂载主前端失败: %v", mountErr))
		}
	} else {
		if logger != nil {
			logger.Info(fmt.Sprintf("[CodingAgentGateway] 主前端服务已注册: /main/ -> %s", mainDistPath))
		}
	}

	// 获取 staticweb 的统一 handler
	handler := previewSvc.GetHandler()

	// 处理 /main/*filepath（主前端）
	s.engine.GET("/main/*filepath", func(c *gin.Context) {
		handler.ServeHTTP(c.Writer, c.Request)
	})

	// 重定向 /main 到 /main/
	s.engine.GET("/main", func(c *gin.Context) {
		c.Redirect(http.StatusMovedPermanently, "/main/")
	})

	// 处理 /pages/:previewId/*filepath（预览页面）
	s.engine.GET("/pages/:previewId/*filepath", func(c *gin.Context) {
		previewId := c.Param("previewId")
		previewHandler := previewSvc.GetPreviewHandler(previewId)
		previewHandler.ServeHTTP(c.Writer, c.Request)
	})

	// 重定向 /pages/:previewId 到 /pages/:previewId/
	s.engine.GET("/pages/:previewId", func(c *gin.Context) {
		previewId := c.Param("previewId")
		c.Redirect(http.StatusMovedPermanently, "/pages/"+previewId+"/")
	})

	if logger != nil {
		logger.Info("[CodingAgentGateway] 静态文件服务已注册: /main/, /pages/:previewId/ (staticweb 统一处理)")
	}
}

// RegisterRoutes 注册 API 路由
func (s *GatewayServer) RegisterRoutes() {
	logger := serverids.GetLogger()

	apiRouter := s.engine.Group("/api")
	gateway.RegisterCodingAgentRoutes(apiRouter, logger)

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
	cfg := config.Get()
	addr := fmt.Sprintf("%s:%d", cfg.Host, cfg.Port)
	s.httpServer = &http.Server{
		Addr:    addr,
		Handler: s.engine,
	}

	logger := serverids.GetLogger()
	logger.Info(fmt.Sprintf("[CodingAgentGateway] HTTP 服务器已启动: http://%s", addr))

	return s.httpServer.ListenAndServe()
}

// Stop 停止服务器（优雅关闭，等待正在处理的请求完成）
func (s *GatewayServer) Stop() error {
	logger := serverids.GetLogger()
	logger.Info("[CodingAgentGateway] 正在停止服务器...")

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	return s.httpServer.Shutdown(ctx)
}
