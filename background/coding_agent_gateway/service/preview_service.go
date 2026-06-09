package service

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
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
