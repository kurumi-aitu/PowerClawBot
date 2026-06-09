package main

import (
	"os"
	"path/filepath"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/coding_agent_gateway/service"
	serverids "power-claw-bot/common/serverIds"

	"power-claw-bot/impls"
	"power-claw-bot/logger"
)

// appConfig 全局配置实例
var appConfig *config.Config

// gitService 全局 git 操作服务实例
var gitService service.IGitService

// sessionService 全局会话服务实例
var sessionService *service.SessionService

// templateService 全局模板服务实例
var templateService *service.TemplateService

// userService 全局用户服务实例
var userService *service.UserService

// previewService 全局预览服务实例
var previewService *service.PreviewService

// registerServices 注册所有服务
// 注册顺序有依赖关系：IPowerClawConfig 必须在 ILogger 之前注册，
// 因为 logger 的初始化需要从配置中获取 rootDir。
func registerServices() {
	// 注册配置实现（IPowerClawConfig）
	impls.Register()

	// 注册日志实现（ILogger），依赖 IPowerClawConfig
	logger.Register()

	// 从 exe 同级目录的 .env 文件加载环境变量（仅当环境变量未设置时生效）
	config.LoadEnvFile()

	// 加载本模块配置
	appConfig = config.Load()

	// 获取日志记录器
	log := serverids.GetLogger()
	log.Info("[CodingAgentGateway] 配置已加载: " + appConfig.String())

	// 根据 GIT_TYPE 配置创建对应的 git 操作服务
	switch appConfig.GitType {
	case config.GitTypeGitee:
		gitService = service.NewGiteeGitService(log, appConfig)
		log.Info("[CodingAgentGateway] 使用 Gitee Git 服务")
	case config.GitTypeCNB:
		gitService = service.NewCnbGitService(log, appConfig)
		log.Info("[CodingAgentGateway] 使用 CNB Git 服务")
	default:
		// 默认使用 GitHub
		gitService = service.NewGitHubGitService(log, appConfig)
		log.Info("[CodingAgentGateway] 使用 GitHub Git 服务")
	}

	// 创建会话服务
	sessionService = service.NewSessionService(log)

	// 获取 exe 所在目录
	exePath, err := os.Executable()
	if err != nil {
		log.Error("[CodingAgentGateway] 获取 exe 路径失败: " + err.Error())
		exePath = "."
	}
	baseDir := filepath.Dir(exePath)

	// 创建用户服务
	userService = service.NewUserService(log, baseDir)
	log.Info("[CodingAgentGateway] 用户服务已初始化，用户数据文件: " + filepath.Join(baseDir, "users", "users.json"))

	// 创建模板服务
	templateService = service.NewTemplateService(log, baseDir, userService)
	log.Info("[CodingAgentGateway] 模板服务已初始化，用户目录: " + templateService.GetUsersDir())

	// 创建预览服务（与 API 服务同域）
	previewService = service.NewPreviewService(log)
	log.Info("[CodingAgentGateway] 预览服务已初始化")
}
