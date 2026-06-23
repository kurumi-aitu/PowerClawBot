package routes

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/gateway/middleware"
)

// getWorkspaceDir 获取会话的工作目录
func getWorkspaceDir(sessionId string) string {
	config := getConfig()
	rootDir := config.GetRootDir()

	if sessionId != "" {
		// 会话工作目录: {rootDir}/workflow_contexts/{sessionId}/workspace
		return filepath.Join(rootDir, "workflow_contexts", sessionId, "workspace")
	}

	// 无 sessionId 时返回根目录
	return rootDir
}

// RegisterWorkspaceRoutes 注册工作空间相关路由
func RegisterWorkspaceRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	workspaceRouter := router.Group("/workspace")
	{
		// 浏览工作目录
		workspaceRouter.GET("/browse", middleware.AuthenticateToken(), func(c *gin.Context) {
			dirPath := c.Query("path")
			if dirPath == "" {
				dirPath = getWorkspaceDir(c.Query("sessionId"))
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
		workspaceRouter.POST("/mkdir", middleware.AuthenticateToken(), func(c *gin.Context) {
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
		workspaceRouter.DELETE("/", middleware.AuthenticateToken(), func(c *gin.Context) {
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

		// 获取工作目录路径
		workspaceRouter.GET("/dir", middleware.AuthenticateToken(), func(c *gin.Context) {
			sessionId := c.Query("sessionId")
			workspaceDir := getWorkspaceDir(sessionId)

			// 确保目录存在
			os.MkdirAll(workspaceDir, 0755)

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    workspaceDir,
			})
		})

		// 列出工作目录下的文件/目录
		workspaceRouter.GET("/files", middleware.AuthenticateToken(), func(c *gin.Context) {
			relativePath := c.Query("relativePath")
			sessionId := c.Query("sessionId")
			workspaceDir := getWorkspaceDir(sessionId)

			// 确保目录存在
			os.MkdirAll(workspaceDir, 0755)

			// 构建完整路径
			fullPath := workspaceDir
			if relativePath != "" {
				fullPath = filepath.Join(workspaceDir, relativePath)
			}

			// 安全检查：防止路径遍历攻击
			absPath, err := filepath.Abs(fullPath)
			if err != nil || !strings.HasPrefix(absPath, workspaceDir) {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的路径",
				})
				return
			}

			// 检查目录是否存在
			info, err := os.Stat(absPath)
			if err != nil || !info.IsDir() {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "目录不存在",
				})
				return
			}

			// 读取目录内容
			entries, err := os.ReadDir(absPath)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "读取目录失败",
				})
				return
			}

			files := make([]gin.H, 0, len(entries))
			for _, entry := range entries {
				entryInfo, err := entry.Info()
				if err != nil {
					continue
				}
				files = append(files, gin.H{
					"name":        entry.Name(),
					"isDirectory": entry.IsDir(),
					"size":        entryInfo.Size(),
					"mtime":       entryInfo.ModTime().UnixMilli(),
				})
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    files,
			})
		})

		// 读取文件内容
		workspaceRouter.GET("/file-content", middleware.AuthenticateToken(), func(c *gin.Context) {
			relativePath := c.Query("relativePath")
			sessionId := c.Query("sessionId")
			workspaceDir := getWorkspaceDir(sessionId)

			if relativePath == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "文件路径不能为空",
				})
				return
			}

			// 构建完整路径
			fullPath := filepath.Join(workspaceDir, relativePath)

			// 安全检查：防止路径遍历攻击
			absPath, err := filepath.Abs(fullPath)
			if err != nil || !strings.HasPrefix(absPath, workspaceDir) {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的路径",
				})
				return
			}

			// 检查文件是否存在
			info, err := os.Stat(absPath)
			if err != nil || info.IsDir() {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "文件不存在",
				})
				return
			}

			// 读取文件内容
			content, err := os.ReadFile(absPath)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "读取文件失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    string(content),
			})
		})

		// 下载文件
		workspaceRouter.GET("/download", middleware.AuthenticateToken(), func(c *gin.Context) {
			relativePath := c.Query("relativePath")
			sessionId := c.Query("sessionId")
			workspaceDir := getWorkspaceDir(sessionId)

			if relativePath == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "文件路径不能为空",
				})
				return
			}

			// 构建完整路径
			fullPath := filepath.Join(workspaceDir, relativePath)

			// 安全检查：防止路径遍历攻击
			absPath, err := filepath.Abs(fullPath)
			if err != nil || !strings.HasPrefix(absPath, workspaceDir) {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的路径",
				})
				return
			}

			// 检查文件是否存在
			info, err := os.Stat(absPath)
			if err != nil || info.IsDir() {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "文件不存在",
				})
				return
			}

			// 设置响应头
			c.Header("Content-Description", "File Transfer")
			c.Header("Content-Transfer-Encoding", "binary")
			c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=%s", filepath.Base(absPath)))
			c.Header("Content-Type", "application/octet-stream")

			// 发送文件
			c.File(absPath)
		})

		// 获取文件信息（用于文件树节点展开）
		workspaceRouter.GET("/file-info", middleware.AuthenticateToken(), func(c *gin.Context) {
			relativePath := c.Query("relativePath")
			sessionId := c.Query("sessionId")
			workspaceDir := getWorkspaceDir(sessionId)

			if relativePath == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "路径不能为空",
				})
				return
			}

			// 构建完整路径
			fullPath := filepath.Join(workspaceDir, relativePath)

			// 安全检查
			absPath, err := filepath.Abs(fullPath)
			if err != nil || !strings.HasPrefix(absPath, workspaceDir) {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的路径",
				})
				return
			}

			// 获取文件信息
			info, err := os.Stat(absPath)
			if err != nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "文件或目录不存在",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"name":        info.Name(),
					"isDirectory": info.IsDir(),
					"size":        info.Size(),
					"mtime":       info.ModTime().UnixMilli(),
				},
			})
		})
	}
}

// readDirRecursive 递归读取目录（用于文件树初始化）
func readDirRecursive(dirPath string, rootDir string) ([]gin.H, error) {
	entries, err := os.ReadDir(dirPath)
	if err != nil {
		return nil, err
	}

	files := make([]gin.H, 0, len(entries))
	for _, entry := range entries {
		entryPath := filepath.Join(dirPath, entry.Name())
		relPath, _ := filepath.Rel(rootDir, entryPath)

		entryInfo, err := entry.Info()
		if err != nil {
			continue
		}

		item := gin.H{
			"name":        entry.Name(),
			"path":        relPath,
			"isDirectory": entry.IsDir(),
			"size":        entryInfo.Size(),
			"mtime":       entryInfo.ModTime().UnixMilli(),
		}

		// 如果是目录，递归读取子目录（限制深度）
		if entry.IsDir() {
			children, err := readDirRecursive(entryPath, rootDir)
			if err == nil {
				item["children"] = children
			}
		}

		files = append(files, item)
	}

	return files, nil
}
