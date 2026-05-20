package routes

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"time"

	"github.com/gin-gonic/gin"
)

// RegisterUploadRoutes 注册文件上传相关路由
func RegisterUploadRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	uploadRouter := router.Group("/upload")
	{
		// 上传文件
		uploadRouter.POST("/", func(c *gin.Context) {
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
			if config == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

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

		// 上传头像
		uploadRouter.POST("/avatar", func(c *gin.Context) {
			file, err := c.FormFile("file")
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "未上传文件",
				})
				return
			}

			// 验证文件大小（最大 5MB）
			if file.Size > 5*1024*1024 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "文件大小超过限制（最大 5MB）",
				})
				return
			}

			// 验证文件类型
			ext := filepath.Ext(file.Filename)
			if ext != ".jpg" && ext != ".jpeg" && ext != ".png" && ext != ".gif" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "只支持 jpg、jpeg、png、gif 格式的图片",
				})
				return
			}

			config := getConfig()
			if config == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

			// 创建头像目录
			avatarDir := filepath.Join(config.GetRootDir(), "uploads", "avatars")
			if err := os.MkdirAll(avatarDir, 0755); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建头像目录失败",
				})
				return
			}

			// 保存文件
			avatarPath := filepath.Join(avatarDir, fmt.Sprintf("%d%s", time.Now().UnixMilli(), ext))
			if err := c.SaveUploadedFile(file, avatarPath); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存头像失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "头像上传成功",
				"data": gin.H{
					"path": avatarPath,
				},
			})
		})
	}
}
