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
	mainDistPath := filepath.Join(rootDir, "dist")

	// 检查 dist 目录是否存在
	if _, err := os.Stat(mainDistPath); os.IsNotExist(err) {
		if logger != nil {
			logger.Warn(fmt.Sprintf("[CodingAgentGateway] 前端目录不存在: %s，跳过静态文件服务注册", mainDistPath))
		}
		return
	}

	// 创建主前端文件服务器
	mainFileServer := http.FileServer(http.Dir(mainDistPath))

	// 处理 / 根路径 - 直接返回 index.html
	s.engine.GET("/", func(c *gin.Context) {
		indexPath := filepath.Join(mainDistPath, "index.html")
		if _, err := os.Stat(indexPath); err == nil {
			c.File(indexPath)
			return
		}
		c.Status(http.StatusNotFound)
	})

	// 处理 /index.html
	s.engine.GET("/index.html", func(c *gin.Context) {
		indexPath := filepath.Join(mainDistPath, "index.html")
		if _, err := os.Stat(indexPath); err == nil {
			c.File(indexPath)
			return
		}
		c.Status(http.StatusNotFound)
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

	// 处理其他静态资源（排除 /api/ 和 /pages/ 路由）
	s.engine.NoRoute(func(c *gin.Context) {
		path := c.Request.URL.Path

		// 跳过 API 路由
		if strings.HasPrefix(path, "/api/") {
			c.Status(http.StatusNotFound)
			return
		}
		// 跳过 /pages/ 路由（已单独处理）
		if strings.HasPrefix(path, "/pages/") {
			c.Status(http.StatusNotFound)
			return
		}

		// 尝试提供静态文件
		// 检查文件是否存在
		filePath := filepath.Join(mainDistPath, path)
		if _, err := os.Stat(filePath); err == nil {
			mainFileServer.ServeHTTP(c.Writer, c.Request)
			return
		}

		// SPA fallback: 对于非静态资源请求，返回 index.html
		ext := filepath.Ext(path)
		if ext == "" || ext == ".html" {
			indexPath := filepath.Join(mainDistPath, "index.html")
			if _, err := os.Stat(indexPath); err == nil {
				c.File(indexPath)
				return
			}
		}

		c.Status(http.StatusNotFound)
	})

	if logger != nil {
		logger.Info(fmt.Sprintf("[CodingAgentGateway] 主前端服务已注册: / -> %s", mainDistPath))
		logger.Info("[CodingAgentGateway] 预览服务已注册: /pages/:previewId/")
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
