package service

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
)

// PreviewInfo 预览信息
type PreviewInfo struct {
	// 预览 ID
	PreviewId string `json:"previewId"`
	// 预览 URL 路径（相对路径，前端拼接域名）
	URLPath string `json:"urlPath"`
	// 工作空间路径
	WorkspacePath string `json:"workspacePath"`
	// dist 目录路径
	DistPath string `json:"distPath"`
}

// PreviewService 预览服务
// 管理静态文件服务和预览地址
type PreviewService struct {
	logger  interfaces.ILogger
	previews sync.Map // sessionId -> *PreviewInfo
}

// NewPreviewService 创建预览服务实例
func NewPreviewService(logger interfaces.ILogger) *PreviewService {
	return &PreviewService{
		logger: logger,
	}
}

// RegisterRoutes 注册静态文件服务路由到 gin 引擎
func (p *PreviewService) RegisterRoutes(engine *gin.Engine) {
	engine.GET("/pages/:previewId/*filePath", p.handleStaticFiles)
	engine.GET("/pages/:previewId", p.handleStaticFiles)
	p.logger.Info("[PreviewService] 静态文件路由已注册: /pages/:previewId")
}

// GetOrCreatePreview 获取或创建预览
func (p *PreviewService) GetOrCreatePreview(sessionId, workspacePath string) (*PreviewInfo, error) {
	// 检查是否已有预览
	if info, ok := p.previews.Load(sessionId); ok {
		preview := info.(*PreviewInfo)
		// 验证 dist 目录是否还存在
		if _, err := os.Stat(preview.DistPath); err == nil {
			return preview, nil
		}
		// dist 目录不存在，删除旧预览
		p.previews.Delete(sessionId)
	}

	// 查找 dist 目录
	distPath := p.findDistPath(workspacePath)
	if distPath == "" {
		return nil, fmt.Errorf("未找到 dist 目录，请先构建项目")
	}

	// 生成预览 ID
	previewId, err := generatePreviewId()
	if err != nil {
		return nil, fmt.Errorf("生成预览 ID 失败: %w", err)
	}

	// 创建预览信息（只返回相对路径，前端拼接当前域名）
	preview := &PreviewInfo{
		PreviewId:     previewId,
		URLPath:       fmt.Sprintf("/pages/%s", previewId),
		WorkspacePath: workspacePath,
		DistPath:      distPath,
	}

	// 存储预览信息
	p.previews.Store(sessionId, preview)

	p.logger.Info(fmt.Sprintf("[PreviewService] 预览已创建: sessionId=%s, path=%s, dist=%s", sessionId, preview.URLPath, distPath))

	return preview, nil
}

// GetPreview 获取预览信息
func (p *PreviewService) GetPreview(sessionId string) *PreviewInfo {
	if info, ok := p.previews.Load(sessionId); ok {
		return info.(*PreviewInfo)
	}
	return nil
}

// DeletePreview 删除预览
func (p *PreviewService) DeletePreview(sessionId string) {
	p.previews.Delete(sessionId)
	p.logger.Info(fmt.Sprintf("[PreviewService] 预览已删除: sessionId=%s", sessionId))
}

// findDistPath 查找 dist 目录
func (p *PreviewService) findDistPath(workspacePath string) string {
	// 常见的 dist 目录位置
	candidates := []string{
		filepath.Join(workspacePath, "dist"),
		filepath.Join(workspacePath, "build"),
		filepath.Join(workspacePath, "out"),
		filepath.Join(workspacePath, "public"),
		filepath.Join(workspacePath, ".output", "public"),
		filepath.Join(workspacePath, ".next"),
	}

	for _, path := range candidates {
		if info, err := os.Stat(path); err == nil && info.IsDir() {
			// 检查是否有 index.html
			if _, err := os.Stat(filepath.Join(path, "index.html")); err == nil {
				return path
			}
		}
	}

	return ""
}

// handleStaticFiles 处理静态文件请求
func (p *PreviewService) handleStaticFiles(c *gin.Context) {
	previewId := c.Param("previewId")
	filePath := c.Param("filePath")

	// 去掉开头的 /
	filePath = strings.TrimPrefix(filePath, "/")

	// 查找对应的预览
	var targetDist string
	p.previews.Range(func(key, value interface{}) bool {
		preview := value.(*PreviewInfo)
		if preview.PreviewId == previewId {
			targetDist = preview.DistPath
			return false
		}
		return true
	})

	if targetDist == "" {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"error":   "预览不存在",
		})
		return
	}

	// 构建文件路径
	if filePath == "" {
		filePath = "index.html"
	}

	fullPath := filepath.Join(targetDist, filePath)

	// 安全检查：防止路径遍历
	if !strings.HasPrefix(filepath.Clean(fullPath), filepath.Clean(targetDist)) {
		c.JSON(http.StatusForbidden, gin.H{
			"success": false,
			"error":   "禁止访问",
		})
		return
	}

	// 检查文件是否存在
	if _, err := os.Stat(fullPath); os.IsNotExist(err) {
		// 尝试添加 .html 后缀
		if _, err := os.Stat(fullPath + ".html"); err == nil {
			fullPath = fullPath + ".html"
		} else {
			// SPA 回退：返回 index.html
			fullPath = filepath.Join(targetDist, "index.html")
		}
	}

	// 如果是 index.html，修改资源路径为包含 previewId 的路径
	if filepath.Base(fullPath) == "index.html" {
		content, err := os.ReadFile(fullPath)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{
				"success": false,
				"error":   "读取文件失败",
			})
			return
		}

		// 将绝对路径 /assets/ 改为 /pages/{previewId}/assets/
		basePath := fmt.Sprintf("/pages/%s", previewId)
		modifiedContent := strings.ReplaceAll(string(content), `"/assets/`, fmt.Sprintf(`"%s/assets/`, basePath))
		modifiedContent = strings.ReplaceAll(modifiedContent, `'/assets/`, fmt.Sprintf(`'%s/assets/`, basePath))

		c.Header("Content-Type", "text/html; charset=utf-8")
		c.String(http.StatusOK, modifiedContent)
		return
	}

	// 提供文件
	c.File(fullPath)
}

// generatePreviewId 生成随机预览 ID
func generatePreviewId() (string, error) {
	bytes := make([]byte, 8)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	return hex.EncodeToString(bytes), nil
}
