package service

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"strings"
	"sync"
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
	logger   interfaces.ILogger
	previews sync.Map // sessionId -> *PreviewInfo
}

// NewPreviewService 创建预览服务实例
func NewPreviewService(logger interfaces.ILogger) *PreviewService {
	return &PreviewService{
		logger: logger,
	}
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

	// 创建预览信息
	preview := &PreviewInfo{
		PreviewId:     previewId,
		URLPath:       fmt.Sprintf("/pages/%s", previewId),
		WorkspacePath: workspacePath,
		DistPath:      distPath,
	}

	// 存储预览信息
	p.previews.Store(sessionId, preview)

	p.logger.Info(fmt.Sprintf("[PreviewService] 预览已创建: sessionId=%s, previewId=%s, dist=%s", sessionId, previewId, distPath))

	return preview, nil
}

// GetPreview 获取预览信息（通过 sessionId）
func (p *PreviewService) GetPreview(sessionId string) *PreviewInfo {
	if info, ok := p.previews.Load(sessionId); ok {
		return info.(*PreviewInfo)
	}
	return nil
}

// GetPage 获取页面配置（通过 previewId）- 用于 setupCustomPages
func (p *PreviewService) GetPage(previewId string) *PreviewInfo {
	var result *PreviewInfo
	p.previews.Range(func(key, value interface{}) bool {
		preview := value.(*PreviewInfo)
		if preview.PreviewId == previewId {
			result = preview
			return false
		}
		return true
	})
	return result
}

// DeletePreview 删除预览
func (p *PreviewService) DeletePreview(sessionId string) {
	p.previews.Delete(sessionId)
	p.logger.Info(fmt.Sprintf("[PreviewService] 预览已删除: sessionId=%s", sessionId))
}

// ServeHTTP 实现 http.Handler 接口，提供 SPA 静态文件服务
// 当请求的文件不存在且无扩展名时，回退到 index.html（SPA 模式）
func (p *PreviewService) ServeHTTP(w http.ResponseWriter, r *http.Request, preview *PreviewInfo) {
	// 检查目录是否存在
	if _, err := os.Stat(preview.DistPath); os.IsNotExist(err) {
		http.NotFound(w, r)
		return
	}

	// 获取请求路径（去除前缀）
	requestPath := r.URL.Path
	// 去除 /pages/:previewId 前缀
	prefix := fmt.Sprintf("/pages/%s", preview.PreviewId)
	if strings.HasPrefix(requestPath, prefix) {
		requestPath = strings.TrimPrefix(requestPath, prefix)
	}
	if requestPath == "" || requestPath == "/" {
		requestPath = "/index.html"
	}

	// 构建文件路径
	filePath := filepath.Join(preview.DistPath, filepath.FromSlash(requestPath))

	// 安全检查：防止路径遍历
	if !filepath.HasPrefix(filepath.Clean(filePath), filepath.Clean(preview.DistPath)) {
		http.NotFound(w, r)
		return
	}

	// 检查文件是否存在
	if info, err := os.Stat(filePath); err == nil {
		// 如果是目录，尝试查找 index.html
		if info.IsDir() {
			indexPath := filepath.Join(filePath, "index.html")
			if _, err := os.Stat(indexPath); err == nil {
				p.serveSPAIndex(w, r, indexPath, preview)
				return
			}
			// 目录下没有 index.html，尝试 SPA fallback
			spaIndexPath := filepath.Join(preview.DistPath, "index.html")
			if _, err := os.Stat(spaIndexPath); err == nil {
				p.serveSPAIndex(w, r, spaIndexPath, preview)
				return
			}
			http.NotFound(w, r)
			return
		}

		// 文件存在，直接返回
		http.ServeFile(w, r, filePath)
		return
	}

	// 文件不存在，检查是否需要 SPA fallback
	ext := filepath.Ext(requestPath)
	if ext != "" {
		// 有扩展名的资源文件（.js、.css、.svg 等）不回退，直接返回 404
		http.NotFound(w, r)
		return
	}

	// 无扩展名的路径（如 /about、/user/123）回退到 index.html（SPA 路由）
	indexPath := filepath.Join(preview.DistPath, "index.html")
	if _, err := os.Stat(indexPath); err == nil {
		p.serveSPAIndex(w, r, indexPath, preview)
		return
	}

	http.NotFound(w, r)
}

// serveSPAIndex 返回注入了 <base> 标签和路由前缀脚本的 index.html
// 解决 SPA 路由在子路径下无法正确匹配的问题
func (p *PreviewService) serveSPAIndex(w http.ResponseWriter, r *http.Request, indexPath string, preview *PreviewInfo) {
	// 读取 index.html 内容
	content, err := os.ReadFile(indexPath)
	if err != nil {
		http.Error(w, "读取 index.html 失败", http.StatusInternalServerError)
		return
	}

	// 构建 base 标签，指定基础路径为 /pages/:previewId/
	basePath := fmt.Sprintf("/pages/%s/", preview.PreviewId)
	baseTag := fmt.Sprintf(`<base href="%s">`, basePath)

	// 注入脚本设置路由前缀，供 React Router 等框架使用
	scriptTag := fmt.Sprintf(`<script>window.__PREVIEW_BASE_PATH__ = "%s";</script>`, basePath)

	// 注入到 <head> 中
	htmlStr := string(content)
	injectContent := baseTag + "\n  " + scriptTag
	if strings.Contains(htmlStr, "<head>") {
		htmlStr = strings.Replace(htmlStr, "<head>", "<head>\n  "+injectContent, 1)
	} else if strings.Contains(htmlStr, "<HEAD>") {
		htmlStr = strings.Replace(htmlStr, "<HEAD>", "<HEAD>\n  "+injectContent, 1)
	} else {
		// 如果没有 <head> 标签，在开头插入
		htmlStr = injectContent + "\n" + htmlStr
	}

	// 设置响应头
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")

	// 写入响应
	io.Copy(w, bytes.NewReader([]byte(htmlStr)))
}

// isStaticAsset 检查路径是否是静态资源（有扩展名的文件）
func isStaticAsset(path string) bool {
	ext := filepath.Ext(path)
	return ext != ""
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

// generatePreviewId 生成随机预览 ID
func generatePreviewId() (string, error) {
	bytes := make([]byte, 8)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	return hex.EncodeToString(bytes), nil
}
