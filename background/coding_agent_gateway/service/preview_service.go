package service

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"power-claw-bot/coding_agent_gateway/utils"
	"power-claw-bot/common/interfaces"
	"sync"

	"github.com/bitechdev/ResolveSpec/pkg/server/staticweb"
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
	logger        interfaces.ILogger
	previews      sync.Map // sessionId -> *PreviewInfo
	staticService staticweb.StaticFileService
	mountPrefixes sync.Map // previewId -> urlPrefix (用于跟踪已挂载的前缀)
}

// NewPreviewService 创建预览服务实例
func NewPreviewService(logger interfaces.ILogger) *PreviewService {
	// 创建 staticweb 服务，配置 SPA 支持
	config := staticweb.DefaultServiceConfig()
	service := staticweb.NewService(config)

	return &PreviewService{
		logger:        logger,
		staticService: service,
	}
}

// GetHandler 获取静态文件服务的 HTTP Handler
func (p *PreviewService) GetHandler() http.Handler {
	return p.staticService.Handler()
}

// GetPreviewHandler 获取带 <base> 标签注入的预览 Handler
// 会拦截 HTML 响应，注入 <base href="/pages/<previewId>/"> 标签和路由重写脚本，
// 使前端 SPA 框架（如 React Router）能正确识别应用基路径
func (p *PreviewService) GetPreviewHandler(previewId string) http.Handler {
	return utils.NewPreviewHandler(p.staticService.Handler(), previewId)
}

// MountMainFrontend 挂载主前端到 /main/ 路径
// distPath: 主前端构建产物目录（包含 index.html）
func (p *PreviewService) MountMainFrontend(distPath string) error {
	// 检查目录是否存在
	if _, err := os.Stat(distPath); os.IsNotExist(err) {
		return fmt.Errorf("主前端目录不存在: %s", distPath)
	}

	// 检查 index.html 是否存在
	if _, err := os.Stat(filepath.Join(distPath, "index.html")); os.IsNotExist(err) {
		return fmt.Errorf("主前端目录下不存在 index.html: %s", distPath)
	}

	// 创建文件系统提供者
	provider, err := staticweb.LocalProvider(distPath)
	if err != nil {
		return fmt.Errorf("创建主前端文件系统提供者失败: %w", err)
	}

	// 挂载到 /main/
	mountConfig := staticweb.MountConfig{
		URLPrefix:        "/main",
		Provider:         provider,
		FallbackStrategy: staticweb.HTMLFallback("index.html"), // SPA 支持
		CachePolicy:      staticweb.NoCache(),                  // 禁用缓存
	}

	if err := p.staticService.Mount(mountConfig); err != nil {
		return fmt.Errorf("挂载主前端失败: %w", err)
	}

	p.logger.Info(fmt.Sprintf("[PreviewService] 主前端已挂载: /main/ -> %s", distPath))
	return nil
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
		p.removeMount(sessionId)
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

	// 构建 URL 前缀
	urlPrefix := fmt.Sprintf("/pages/%s", previewId)

	// 创建文件系统提供者
	provider, err := staticweb.LocalProvider(distPath)
	if err != nil {
		return nil, fmt.Errorf("创建文件系统提供者失败: %w", err)
	}
	p.logger.Debug(fmt.Sprintf("挂载 URLPrefix: %s", urlPrefix))
	// 挂载到 staticweb 服务
	mountConfig := staticweb.MountConfig{
		URLPrefix:        urlPrefix,
		Provider:         provider,
		FallbackStrategy: staticweb.HTMLFallback("index.html"), // SPA 支持
		CachePolicy:      staticweb.NoCache(),                  // 禁用缓存
	}

	if err := p.staticService.Mount(mountConfig); err != nil {
		return nil, fmt.Errorf("挂载静态文件服务失败: %w", err)
	}

	// 创建预览信息
	preview := &PreviewInfo{
		PreviewId:     previewId,
		URLPath:       urlPrefix,
		WorkspacePath: workspacePath,
		DistPath:      distPath,
	}

	// 存储预览信息
	p.previews.Store(sessionId, preview)
	p.mountPrefixes.Store(previewId, urlPrefix)

	p.logger.Info(fmt.Sprintf("[PreviewService] 预览已创建: sessionId=%s, previewId=%s, dist=%s, prefix=%s", sessionId, previewId, distPath, urlPrefix))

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
	p.previews.Range(func(key, value any) bool {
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
	p.removeMount(sessionId)
	p.logger.Info(fmt.Sprintf("[PreviewService] 预览已删除: sessionId=%s", sessionId))
}

// removeMount 移除挂载点
func (p *PreviewService) removeMount(sessionId string) {
	if info, ok := p.previews.Load(sessionId); ok {
		preview := info.(*PreviewInfo)
		urlPrefix := fmt.Sprintf("/pages/%s/", preview.PreviewId)

		// 从 staticweb 服务卸载
		if err := p.staticService.Unmount(urlPrefix); err != nil {
			p.logger.Error(fmt.Sprintf("[PreviewService] 卸载挂载点失败: %v", err))
		}

		// 清理缓存
		p.previews.Delete(sessionId)
		p.mountPrefixes.Delete(preview.PreviewId)
	}
}

// ListMounts 列出所有已挂载的前缀（用于调试）
func (p *PreviewService) ListMounts() []string {
	return p.staticService.ListMounts()
}

// Reload 重新加载所有文件系统提供者
func (p *PreviewService) Reload() error {
	return p.staticService.Reload()
}

// Close 关闭服务，释放所有资源
func (p *PreviewService) Close() error {
	return p.staticService.Close()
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
