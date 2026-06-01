package interfaces

import "power-claw-bot/common/messages"

// ICustomPageConfig 自定义页面配置项（类型别名，实际定义在 messages 包）
type ICustomPageConfig = messages.ICustomPageConfig

// IPageRouterManager 页面路由管理器接口
type IPageRouterManager interface {
	// LoadPages 加载页面配置
	LoadPages(configPath string) error

	// GetPages 获取所有已加载的页面配置
	GetPages() map[string]ICustomPageConfig

	// GetPage 根据页面 ID 获取页面配置
	GetPage(pageId string) (*ICustomPageConfig, error)

	// SetPage 添加或更新页面（自动持久化到文件）
	SetPage(pageId string, config ICustomPageConfig) (*ICustomPageConfig, error)

	// RemovePage 移除页面（自动持久化到文件）
	RemovePage(pageId string) error

	// ReloadPages 重新加载所有页面配置
	ReloadPages() error
}
