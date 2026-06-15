package routes

import (
	"fmt"
	"io"
	"net/http"
	"sync"

	"github.com/gin-gonic/gin"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/gateway/middleware"
)

const maxLogBufferSize = 1000

// logBuffer 日志缓冲区
var (
	logBuffer     []string
	logBufferMu   sync.RWMutex
	streamClients = make(map[chan string]struct{})
	streamMu      sync.RWMutex
)

func init() {
	logBuffer = make([]string, 0, maxLogBufferSize)
}

// addLogToBuffer 添加日志到缓冲区并推送给所有流客户端
func addLogToBuffer(log string) {
	logBufferMu.Lock()
	logBuffer = append(logBuffer, log)
	if len(logBuffer) > maxLogBufferSize {
		logBuffer = logBuffer[1:]
	}
	logBufferMu.Unlock()

	// 推送给所有 Stream 客户端
	streamMu.RLock()
	defer streamMu.RUnlock()
	for ch := range streamClients {
		select {
		case ch <- log:
		default:
			// 客户端来不及消费，跳过
		}
	}
}

// RegisterLogRoutes 注册日志相关路由
func RegisterLogRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	// 注册日志回调
	logger.RegisterCallback(addLogToBuffer)

	logRouter := router.Group("/logs")
	{
		// HTTP Streaming 日志推送（仅管理员）
		logRouter.GET("/stream", middleware.AuthenticateToken(), middleware.RequireAdmin(), func(c *gin.Context) {
			// 设置 HTTP Streaming 响应头
			c.Header("Content-Type", "text/plain; charset=utf-8")
			c.Header("Transfer-Encoding", "chunked")
			c.Header("Cache-Control", "no-cache")
			c.Header("Connection", "keep-alive")
			c.Header("Access-Control-Allow-Origin", "*")
			c.Header("X-Accel-Buffering", "no")

			// 创建客户端通道
			ch := make(chan string, 100)
			streamMu.Lock()
			streamClients[ch] = struct{}{}
			streamMu.Unlock()

			logger.Debug(fmt.Sprintf("[LogsRoute] Stream client connected, total clients: %d", len(streamClients)))

			// 发送历史日志
			logBufferMu.RLock()
			for _, log := range logBuffer {
				fmt.Fprintf(c.Writer, "%s\n", log)
			}
			logBufferMu.RUnlock()
			c.Writer.Flush()

			// 处理客户端断开
			defer func() {
				streamMu.Lock()
				delete(streamClients, ch)
				streamMu.Unlock()
				logger.Debug(fmt.Sprintf("[LogsRoute] Stream client disconnected, remaining clients: %d", len(streamClients)))
			}()

			// 持续推送日志
			c.Stream(func(w io.Writer) bool {
				select {
				case log, ok := <-ch:
					if !ok {
						return false
					}
					fmt.Fprintf(w, "%s\n", log)
					return true
				case <-c.Request.Context().Done():
					return false
				}
			})
		})

		// 获取日志缓冲区（仅管理员）
		logRouter.GET("/buffer", middleware.AuthenticateToken(), middleware.RequireAdmin(), func(c *gin.Context) {
			logBufferMu.RLock()
			defer logBufferMu.RUnlock()

			// 复制缓冲区
			logs := make([]string, len(logBuffer))
			copy(logs, logBuffer)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"logs":  logs,
					"count": len(logs),
				},
			})
		})
	}
}
