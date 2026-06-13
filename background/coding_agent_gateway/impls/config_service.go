package impls

import (
	"context"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/coding_agent_gateway/interfaces"

	"github.com/firasdarwish/ore"
)

// ConfigService 配置服务实现
type ConfigService struct {
	config *config.Config
}

// NewConfigService 创建配置服务实例
func NewConfigService(cfg *config.Config) *ConfigService {
	return &ConfigService{config: cfg}
}

// Get 获取配置
func (s *ConfigService) Get() *config.Config {
	return s.config
}

// GetRootDir 获取根目录
func (s *ConfigService) GetRootDir() string {
	return s.config.RootDir
}

// GetGatewayBaseURL 获取 gateway 基础 URL
func (s *ConfigService) GetGatewayBaseURL() string {
	return s.config.GatewayBaseURL
}

// RegisterConfigService 注册配置服务到 ore 容器
func RegisterConfigService(cfg *config.Config) {
	ore.RegisterFunc[interfaces.IConfigService](
		ore.Singleton,
		func(ctx context.Context) (interfaces.IConfigService, context.Context) {
			return NewConfigService(cfg), ctx
		},
	)
}
