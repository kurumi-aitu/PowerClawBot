package main

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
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

	// 设置自定义页面路由（预览服务）
	server.setupCustomPages(logger)

	// 设置静态文件服务（前端项目）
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

// setupCustomPages 设置自定义页面路由（预览服务）
func (s *GatewayServer) setupCustomPages(logger interfaces.ILogger) {
	// 统一前缀 /pages/:previewId
	s.engine.GET("/pages/:previewId/*filepath", func(c *gin.Context) {
		previewId := c.Param("previewId")
		filepathParam := c.Param("filepath")

		// 从 previewService 获取预览配置
		preview := previewService.GetPage(previewId)
		if preview == nil {
			c.Next()
			return
		}

		// 检查目录是否存在
		if _, err := os.Stat(preview.DistPath); os.IsNotExist(err) {
			c.Next()
			return
		}

		// 构建文件路径
		filePath := filepath.Join(preview.DistPath, filepathParam)

		// 安全检查：防止路径遍历
		if !filepath.HasPrefix(filepath.Clean(filePath), filepath.Clean(preview.DistPath)) {
			c.Next()
			return
		}

		// 检查文件是否存在
		if _, err := os.Stat(filePath); os.IsNotExist(err) {
			// SPA fallback: 返回 index.html
			indexPath := filepath.Join(preview.DistPath, "index.html")
			if _, err := os.Stat(indexPath); err == nil {
				c.File(indexPath)
				return
			}
			c.Next()
			return
		}

		c.File(filePath)
	})

	// 处理 /pages/:previewId (没有 filepath 的情况)
	s.engine.GET("/pages/:previewId", func(c *gin.Context) {
		previewId := c.Param("previewId")

		// 从 previewService 获取预览配置
		preview := previewService.GetPage(previewId)
		if preview == nil {
			c.Next()
			return
		}

		// 检查目录是否存在
		if _, err := os.Stat(preview.DistPath); os.IsNotExist(err) {
			c.Next()
			return
		}

		// SPA fallback: 返回 index.html
		indexPath := filepath.Join(preview.DistPath, "index.html")
		if _, err := os.Stat(indexPath); err == nil {
			c.File(indexPath)
			return
		}

		c.Next()
	})

	if logger != nil {
		logger.Info("[CodingAgentGateway] 自定义页面路由已注册: /pages/:previewId")
	}
}

// setupStaticFiles 设置静态文件服务（前端项目）
func (s *GatewayServer) setupStaticFiles(logger interfaces.ILogger) {
	// 获取当前可执行文件所在目录作为根目录
	exePath, err := os.Executable()
	if err != nil {
		if logger != nil {
			logger.Error(fmt.Sprintf("[CodingAgentGateway] 获取可执行文件路径失败: %v", err))
		}
		return
	}
	rootDir := filepath.Dir(exePath)

	// 默认静态文件目录（coding-agent 前端构建产物）
	publicPath := filepath.Join(rootDir, "coding-agent-dist")
	if _, err := os.Stat(publicPath); err == nil {
		s.engine.Static("/assets", filepath.Join(publicPath, "assets"))
		s.engine.StaticFile("/", filepath.Join(publicPath, "index.html"))
		s.engine.NoRoute(func(c *gin.Context) {
			// SPA fallback
			indexPath := filepath.Join(publicPath, "index.html")
			if _, err := os.Stat(indexPath); err == nil {
				c.File(indexPath)
				return
			}
			c.Status(http.StatusNotFound)
		})
		if logger != nil {
			logger.Info(fmt.Sprintf("[CodingAgentGateway] 默认静态文件服务: %s", publicPath))
		}
	}
}

// RegisterRoutes 注册 API 路由
func (s *GatewayServer) RegisterRoutes() {
	logger := serverids.GetLogger()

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
