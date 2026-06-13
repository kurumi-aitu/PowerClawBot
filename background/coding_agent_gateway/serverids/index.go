package serverids

import (
	"context"
	"power-claw-bot/coding_agent_gateway/interfaces"
	commonInterfaces "power-claw-bot/common/interfaces"

	"github.com/firasdarwish/ore"
)

// GetLogger 获取日志记录器
func GetLogger() commonInterfaces.ILogger {
	ctx := context.Background()
	v, _ := ore.Get[commonInterfaces.ILogger](ctx)
	return v
}

// GetConfigService 获取配置服务
func GetConfigService() interfaces.IConfigService {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IConfigService](ctx)
	return v
}

// GetSessionService 获取会话服务
func GetSessionService() interfaces.ISessionService {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.ISessionService](ctx)
	return v
}

// GetUserService 获取用户服务
func GetUserService() interfaces.IUserService {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IUserService](ctx)
	return v
}

// GetTemplateService 获取模板服务
func GetTemplateService() interfaces.ITemplateService {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.ITemplateService](ctx)
	return v
}

// GetProjectService 获取项目服务
func GetProjectService() interfaces.IProjectService {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IProjectService](ctx)
	return v
}

// GetApplicationService 获取应用服务
func GetApplicationService() interfaces.IApplicationService {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IApplicationService](ctx)
	return v
}

// GetPreviewService 获取预览服务
func GetPreviewService() interfaces.IPreviewService {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IPreviewService](ctx)
	return v
}

// GetTokenCacheService 获取 Token 缓存服务
func GetTokenCacheService() interfaces.ITokenCacheService {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.ITokenCacheService](ctx)
	return v
}

// GetGitService 获取 Git 服务
func GetGitService() interfaces.IGitService {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IGitService](ctx)
	return v
}
