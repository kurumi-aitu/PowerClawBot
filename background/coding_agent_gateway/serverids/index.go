package serverids

import (
	"context"
	"log"
	"power-claw-bot/coding_agent_gateway/interfaces"
	commonInterfaces "power-claw-bot/common/interfaces"

	"github.com/firasdarwish/ore"
)

// getService 从 ore 容器获取服务，失败时记录日志
func getService[T any](name string) T {
	ctx := context.Background()
	v, err := ore.Get[T](ctx)
	if err != nil {
		log.Printf("[serverids] 获取服务 %s 失败: %v", name, err)
	}
	return v
}

// GetLogger 获取日志记录器
func GetLogger() commonInterfaces.ILogger {
	return getService[commonInterfaces.ILogger]("ILogger")
}

// GetSessionService 获取会话服务
func GetSessionService() interfaces.ISessionService {
	return getService[interfaces.ISessionService]("ISessionService")
}

// GetUserService 获取用户服务
func GetUserService() interfaces.IUserService {
	return getService[interfaces.IUserService]("IUserService")
}

// GetTemplateService 获取模板服务
func GetTemplateService() interfaces.ITemplateService {
	return getService[interfaces.ITemplateService]("ITemplateService")
}

// GetProjectService 获取项目服务
func GetProjectService() interfaces.IProjectService {
	return getService[interfaces.IProjectService]("IProjectService")
}

// GetApplicationService 获取应用服务
func GetApplicationService() interfaces.IApplicationService {
	return getService[interfaces.IApplicationService]("IApplicationService")
}

// GetPreviewService 获取预览服务
func GetPreviewService() interfaces.IPreviewService {
	return getService[interfaces.IPreviewService]("IPreviewService")
}

// GetTokenCacheService 获取 Token 缓存服务
func GetTokenCacheService() interfaces.ITokenCacheService {
	return getService[interfaces.ITokenCacheService]("ITokenCacheService")
}

// GetGitService 获取 Git 服务
func GetGitService() interfaces.IGitService {
	return getService[interfaces.IGitService]("IGitService")
}
