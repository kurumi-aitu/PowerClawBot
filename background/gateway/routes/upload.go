package routes

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/gateway/middleware"
	"time"

	"github.com/gin-gonic/gin"
)

// RegisterUploadRoutes 注册文件上传相关路由
func RegisterUploadRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	uploadRouter := router.Group("/upload")
	{
		// 上传文件
		uploadRouter.POST("/", middleware.AuthenticateToken(), func(c *gin.Context) {
			file, err := c.FormFile("file")
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "未上传文件",
				})
				return
			}

			// 验证文件大小（最大 50MB）
			if file.Size > 50*1024*1024 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "文件大小超过限制（最大 50MB）",
				})
				return
			}

			config := getConfig()
			// 创建上传目录
			uploadDir := filepath.Join(config.GetRootDir(), "uploads", fmt.Sprintf("%d", time.Now().UnixMilli()))
			if err := os.MkdirAll(uploadDir, 0755); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建上传目录失败",
				})
				return
			}

			// 保存文件
			uploadPath := filepath.Join(uploadDir, file.Filename)
			if err := c.SaveUploadedFile(file, uploadPath); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存文件失败",
				})
				return
			}

			if logger != nil {
				logger.Info(fmt.Sprintf("[UploadRoute] 文件已上传: %s (%d bytes)", uploadPath, file.Size))
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "文件上传成功",
				"data": gin.H{
					"filename": file.Filename,
					"size":     file.Size,
					"path":     uploadPath,
				},
			})
		})

		// 多文件上传
		uploadRouter.POST("/multiple", middleware.AuthenticateToken(), func(c *gin.Context) {
			// 获取多个文件
			form, err := c.MultipartForm()
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "获取上传文件失败",
				})
				return
			}

			files := form.File["files"]
			if len(files) == 0 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "未上传文件",
				})
				return
			}

			config := getConfig()
			// 创建上传目录
			uploadDir := filepath.Join(config.GetRootDir(), "uploads", fmt.Sprintf("%d", time.Now().UnixMilli()))
			if err := os.MkdirAll(uploadDir, 0755); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建上传目录失败",
				})
				return
			}

			// 保存所有文件
			uploadedFiles := make([]gin.H, 0, len(files))
			for _, file := range files {
				// 验证文件大小（最大 50MB）
				if file.Size > 50*1024*1024 {
					c.JSON(http.StatusBadRequest, gin.H{
						"success": false,
						"error":   fmt.Sprintf("文件 %s 大小超过限制（最大 50MB）", file.Filename),
					})
					return
				}

				// 保存文件
				uploadPath := filepath.Join(uploadDir, file.Filename)
				if err := c.SaveUploadedFile(file, uploadPath); err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   fmt.Sprintf("保存文件 %s 失败", file.Filename),
					})
					return
				}

				uploadedFiles = append(uploadedFiles, gin.H{
					"filename": file.Filename,
					"size":     file.Size,
					"path":     uploadPath,
				})
			}

			if logger != nil {
				logger.Info(fmt.Sprintf("[UploadRoute] 多文件上传完成: %d 个文件", len(uploadedFiles)))
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "文件上传成功",
				"data":    uploadedFiles,
			})
		})

	}
}
