package routes

import (
	"net/http"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"
	"power-claw-bot/common/interfaces"
)

// RegisterWorkspaceRoutes 注册工作空间相关路由
func RegisterWorkspaceRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	workspaceRouter := router.Group("/workspace")
	{
		// 浏览工作目录
		workspaceRouter.GET("/browse", func(c *gin.Context) {
			dirPath := c.Query("path")
			if dirPath == "" {
				config := getConfig()
				if config == nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "配置服务不可用",
					})
					return
				}
				dirPath = config.GetRootDir()
			}

			// 检查目录是否存在
			info, err := os.Stat(dirPath)
			if err != nil || !info.IsDir() {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "目录不存在",
				})
				return
			}

			// 读取目录内容
			entries, err := os.ReadDir(dirPath)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "读取目录失败",
				})
				return
			}

			files := make([]gin.H, 0, len(entries))
			for _, entry := range entries {
				info, err := entry.Info()
				if err != nil {
					continue
				}
				files = append(files, gin.H{
					"name":      entry.Name(),
					"path":      filepath.Join(dirPath, entry.Name()),
					"isDir":     entry.IsDir(),
					"size":      info.Size(),
					"updatedAt": info.ModTime().UnixMilli(),
				})
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"path":  dirPath,
					"files": files,
				},
			})
		})

		// 创建目录
		workspaceRouter.POST("/mkdir", func(c *gin.Context) {
			var req struct {
				Path string `json:"path" binding:"required"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效",
				})
				return
			}

			if err := os.MkdirAll(req.Path, 0755); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建目录失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "目录创建成功",
			})
		})

		// 删除文件或目录
		workspaceRouter.DELETE("/", func(c *gin.Context) {
			var req struct {
				Path string `json:"path" binding:"required"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效",
				})
				return
			}

			if err := os.RemoveAll(req.Path); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "删除成功",
			})
		})
	}
}
