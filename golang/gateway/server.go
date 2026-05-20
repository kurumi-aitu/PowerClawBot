package main

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/gateway/channel"
	"time"

	serverids "power-claw-bot/common/serverIds"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
)

// GatewayServer 网关服务器
type GatewayServer struct {
	// Gin 引擎
	engine *gin.Engine
	// HTTP 服务器
	httpServer *http.Server
	// WebSocket 升级器
	upgrader websocket.Upgrader
	// 配置
	config interfaces.IPowerClawConfig
	// 日志记录器
	logger interfaces.ILogger
	// 页面路由管理器
	pageRouterManager interfaces.IPageRouterManager
}

// NewGatewayServer 创建网关服务器实例
func NewGatewayServer() *GatewayServer {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	pageRouterManager := serverids.GetPageRouterManager()

	// 设置 Gin 模式
	gin.SetMode(gin.ReleaseMode)

	engine := gin.New()

	// 启用自动重定向尾部斜杠，提供更好的用户体验
	// CORS 已正确配置，301 重定向不会有问题
	engine.RedirectTrailingSlash = true

	// WebSocket 升级器
	upgrader := websocket.Upgrader{
		CheckOrigin: func(r *http.Request) bool {
			return true // 允许所有来源
		},
	}

	server := &GatewayServer{
		engine:            engine,
		config:            config,
		logger:            logger,
		pageRouterManager: pageRouterManager,
		upgrader:          upgrader,
	}

	// 设置中间件
	server.setupMiddlewares()

	// 设置 WebSocket 路由
	server.setupWebSocket()

	// 设置自定义页面路由
	server.setupCustomPages()

	// 设置静态文件服务
	server.setupStaticFiles()

	return server
}

// setupMiddlewares 设置中间件
func (s *GatewayServer) setupMiddlewares() {
	// 错误恢复 - 必须最先注册
	s.engine.Use(gin.Recovery())

	// 请求日志
	s.engine.Use(func(c *gin.Context) {
		if s.logger != nil {
			s.logger.Debug(fmt.Sprintf("[Gateway] %s %s", c.Request.Method, c.Request.URL.Path))
		}
		c.Next()
	})
	// CORS 跨域支持 - 必须在所有路由之前注册
	if s.config.GetCorsEnabled() {
		s.logger.Info("CORS 跨域支持已启用")
		s.engine.Use(cors.New(cors.Config{
			// 允许的前端源
			AllowOrigins: []string{
				"http://localhost:5173", // Vite 开发服务器
				"http://127.0.0.1:5173", // 有些浏览器会用这个
			},
			AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
			AllowHeaders:     []string{"Origin", "Content-Type", "Authorization", "Accept", "X-Requested-With"},
			ExposeHeaders:    []string{"Content-Length"},
			AllowCredentials: true,
			MaxAge:           12 * time.Hour,
		}))
	}
}

// setupWebSocket 设置 WebSocket 路由
func (s *GatewayServer) setupWebSocket() {
	s.engine.GET("/ws", func(c *gin.Context) {
		conn, err := s.upgrader.Upgrade(c.Writer, c.Request, nil)
		if err != nil {
			if s.logger != nil {
				s.logger.Error(fmt.Sprintf("[Gateway] WebSocket 升级失败: %v", err))
			}
			return
		}

		// 获取 token 和 sessionId 参数
		token := c.Query("token")
		sessionId := c.Query("sessionId")

		// 创建 WebSocket 消息通道
		ch := channel.NewWebSocketChannel(conn, token, sessionId)
		if s.logger != nil {
			s.logger.Info(fmt.Sprintf("[Gateway] WebSocket 连接已建立: %s", ch.GetId()))
		}
	})
}

// setupCustomPages 设置自定义页面路由
func (s *GatewayServer) setupCustomPages() {
	// 统一前缀 /pages/:pageId
	s.engine.GET("/pages/:pageId/*filepath", func(c *gin.Context) {
		pageId := c.Param("pageId")
		filepathParam := c.Param("filepath")

		if s.pageRouterManager == nil {
			c.Next()
			return
		}

		pageConfig, err := s.pageRouterManager.GetPage(pageId)
		if err != nil || pageConfig == nil {
			c.Next()
			return
		}

		// 检查目录是否存在
		if _, err := os.Stat(pageConfig.Dir); os.IsNotExist(err) {
			c.Next()
			return
		}

		// 构建文件路径
		filePath := filepath.Join(pageConfig.Dir, filepathParam)

		// 检查文件是否存在
		if _, err := os.Stat(filePath); os.IsNotExist(err) {
			// SPA fallback: 返回 index.html
			indexPath := filepath.Join(pageConfig.Dir, "index.html")
			if _, err := os.Stat(indexPath); err == nil {
				c.File(indexPath)
				return
			}
			c.Next()
			return
		}

		c.File(filePath)
	})

	// 处理 /pages/:pageId (没有 filepath 的情况)
	s.engine.GET("/pages/:pageId", func(c *gin.Context) {
		pageId := c.Param("pageId")

		if s.pageRouterManager == nil {
			c.Next()
			return
		}

		pageConfig, err := s.pageRouterManager.GetPage(pageId)
		if err != nil || pageConfig == nil {
			c.Next()
			return
		}

		// 检查目录是否存在
		if _, err := os.Stat(pageConfig.Dir); os.IsNotExist(err) {
			c.Next()
			return
		}

		// SPA fallback: 返回 index.html
		indexPath := filepath.Join(pageConfig.Dir, "index.html")
		if _, err := os.Stat(indexPath); err == nil {
			c.File(indexPath)
			return
		}

		c.Next()
	})

	if s.logger != nil {
		s.logger.Info("[Gateway] 自定义页面路由已注册: /pages/:pageId")
	}
}

// setupStaticFiles 设置静态文件服务
func (s *GatewayServer) setupStaticFiles() {
	// 默认静态文件目录
	publicPath := filepath.Join(s.config.GetRootDir(), "web-ui", "dist")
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
		if s.logger != nil {
			s.logger.Info(fmt.Sprintf("[Gateway] 默认静态文件服务: %s", publicPath))
		}
	}
}

// InitPages 初始化页面路由
func (s *GatewayServer) InitPages() error {
	if s.pageRouterManager == nil {
		return nil
	}

	if err := s.pageRouterManager.LoadPages(""); err != nil {
		return fmt.Errorf("加载页面配置失败: %w", err)
	}

	// 打印加载的页面信息
	pages := s.pageRouterManager.GetPages()
	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("[Gateway] 已加载 %d 个自定义页面", len(pages)))
		for pageId, config := range pages {
			dirExists := false
			if _, err := os.Stat(config.Dir); err == nil {
				dirExists = true
			}
			s.logger.Info(fmt.Sprintf("[Gateway]   - %s: dir=%s, exists=%v, urlPath=%s", pageId, config.Dir, dirExists, config.UrlPath))
		}
	}

	return nil
}

// RegisterRoutes 注册路由
func (s *GatewayServer) RegisterRoutes(router *gin.RouterGroup) {
	// 路由已经在 main.go 中注册
}

// GetEngine 获取 Gin 引擎
func (s *GatewayServer) GetEngine() *gin.Engine {
	return s.engine
}

// Start 启动服务器
func (s *GatewayServer) Start() error {
	host := s.config.GetHost()
	port := s.config.GetPort()

	addr := fmt.Sprintf("%s:%d", host, port)
	s.httpServer = &http.Server{
		Addr:    addr,
		Handler: s.engine,
	}

	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("[Gateway] HTTP 服务器已启动: http://%s", addr))
		s.logger.Info(fmt.Sprintf("[Gateway] WebSocket 服务器已启动: ws://%s/ws", addr))
	}

	return s.httpServer.ListenAndServe()
}

// Stop 停止服务器
func (s *GatewayServer) Stop() error {
	if s.httpServer != nil {
		if s.logger != nil {
			s.logger.Info("[Gateway] 正在停止服务器...")
		}
		return s.httpServer.Close()
	}
	return nil
}
