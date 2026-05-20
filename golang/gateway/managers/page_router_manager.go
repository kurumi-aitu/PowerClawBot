package managers

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"

	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
)

// PageRouterManager 页面路由管理器实现
// 运行时动态管理静态页面路由
type PageRouterManager struct {
	// 已加载的页面配置映射
	pages map[string]interfaces.ICustomPageConfig
	// 配置文件路径
	configFilePath string
	// 配置
	config interfaces.IPowerClawConfig
	// 日志记录器
	logger interfaces.ILogger
	// 互斥锁
	mu sync.RWMutex
}

// NewPageRouterManager 创建页面路由管理器实例
func NewPageRouterManager() *PageRouterManager {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()

	return &PageRouterManager{
		pages:  make(map[string]interfaces.ICustomPageConfig),
		config: config,
		logger: logger,
	}
}

// getDefaultConfigPath 获取配置文件默认路径
func (m *PageRouterManager) getDefaultConfigPath() string {
	return filepath.Join(m.config.GetRootDir(), "www", "index.json")
}

// savePages 持久化页面配置到文件
func (m *PageRouterManager) savePages() error {
	targetPath := m.configFilePath
	if targetPath == "" {
		targetPath = m.getDefaultConfigPath()
	}

	// 确保目录存在
	dir := filepath.Dir(targetPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("创建目录失败: %w", err)
	}

	m.mu.RLock()
	pagesToSave := make(map[string]interfaces.ICustomPageConfig)
	for pageId, pageConfig := range m.pages {
		pagesToSave[pageId] = pageConfig
	}
	m.mu.RUnlock()

	jsonData, err := json.MarshalIndent(pagesToSave, "", "    ")
	if err != nil {
		return fmt.Errorf("序列化页面配置失败: %w", err)
	}

	if err := os.WriteFile(targetPath, jsonData, 0644); err != nil {
		return fmt.Errorf("写入页面配置文件失败: %w", err)
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[PageRouterManager] 页面配置已保存到: %s", targetPath))
	}
	return nil
}

// LoadPages 从配置文件加载页面
func (m *PageRouterManager) LoadPages(configPath string) error {
	targetPath := configPath
	if targetPath == "" {
		targetPath = m.getDefaultConfigPath()
	}
	m.configFilePath = targetPath

	// 检查文件是否存在
	if _, err := os.Stat(targetPath); os.IsNotExist(err) {
		if m.logger != nil {
			m.logger.Warn(fmt.Sprintf("[PageRouterManager] 配置文件不存在: %s", targetPath))
		}
		return nil
	}

	data, err := os.ReadFile(targetPath)
	if err != nil {
		return fmt.Errorf("读取页面配置文件失败: %w", err)
	}

	var rawPages map[string]interfaces.ICustomPageConfig
	if err := json.Unmarshal(data, &rawPages); err != nil {
		return fmt.Errorf("解析页面配置文件失败: %w", err)
	}

	m.mu.Lock()
	m.pages = make(map[string]interfaces.ICustomPageConfig)
	for pageId, pageConfig := range rawPages {
		if pageConfig.UrlPath != "" && pageConfig.Dir != "" {
			if pageConfig.Name == "" {
				pageConfig.Name = pageId
			}
			m.pages[pageId] = pageConfig
		}
	}
	m.mu.Unlock()

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[PageRouterManager] 从 %s 加载了 %d 个页面", targetPath, len(m.pages)))
	}
	return nil
}

// GetPages 获取所有已加载的页面配置
func (m *PageRouterManager) GetPages() map[string]interfaces.ICustomPageConfig {
	m.mu.RLock()
	defer m.mu.RUnlock()

	result := make(map[string]interfaces.ICustomPageConfig)
	for id, config := range m.pages {
		result[id] = config
	}
	return result
}

// GetPage 根据页面 ID 获取页面配置
func (m *PageRouterManager) GetPage(pageId string) (*interfaces.ICustomPageConfig, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	config, exists := m.pages[pageId]
	if !exists {
		return nil, fmt.Errorf("页面不存在: %s", pageId)
	}
	return &config, nil
}

// SetPage 添加或更新页面（自动持久化到文件）
func (m *PageRouterManager) SetPage(pageId string, config interfaces.ICustomPageConfig) (*interfaces.ICustomPageConfig, error) {
	// 自动生成 urlPath: /pages/{pageId}
	config.UrlPath = fmt.Sprintf("/pages/%s", pageId)

	m.mu.Lock()
	m.pages[pageId] = config
	m.mu.Unlock()

	if err := m.savePages(); err != nil {
		return nil, err
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[PageRouterManager] 页面 '%s' 已设置: %s -> %s", pageId, config.UrlPath, config.Dir))
	}
	return &config, nil
}

// RemovePage 移除页面（自动持久化到文件）
func (m *PageRouterManager) RemovePage(pageId string) error {
	m.mu.Lock()
	_, exists := m.pages[pageId]
	if !exists {
		m.mu.Unlock()
		return fmt.Errorf("页面不存在: %s", pageId)
	}
	delete(m.pages, pageId)
	m.mu.Unlock()

	if err := m.savePages(); err != nil {
		return err
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[PageRouterManager] 页面 '%s' 已移除", pageId))
	}
	return nil
}

// ReloadPages 重新加载所有页面配置
func (m *PageRouterManager) ReloadPages() error {
	if m.logger != nil {
		m.logger.Info("[PageRouterManager] 重新加载页面配置...")
	}
	return m.LoadPages(m.configFilePath)
}
