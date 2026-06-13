package main

import (
	"power-claw-bot/coding_agent_gateway/config"
	gwimpls "power-claw-bot/coding_agent_gateway/impls/sqlite"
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

// projectService 全局项目服务实例
var projectService *service.ProjectService

// applicationService 全局应用服务实例
var applicationService *service.ApplicationService

// tokenCacheService 全局 Token 缓存服务实例
var tokenCacheService *service.TokenCacheService

// sqliteDB 全局 SQLite 数据库实例
var sqliteDB *gwimpls.SqliteDB

// registerServices 注册所有服务
func registerServices() {
	// 注册配置实现（IPowerClawConfig）
	impls.Register()

	// 注册日志实现（ILogger），依赖 IPowerClawConfig
	logger.Register()

	// 从 exe 同级目录的 .env 文件加载环境变量（仅当环境变量未设置时生效）
	config.LoadEnvFile()

	// 加载并校验配置
	warnings, errors := config.Load().Validate()
	appConfig = config.Get()

	// 获取日志记录器
	log := serverids.GetLogger()

	// 打印配置警告
	for _, w := range warnings {
		log.Warn("[CodingAgentGateway] 配置警告: " + w)
	}

	// 打印配置错误并 panic
	if len(errors) > 0 {
		for _, e := range errors {
			log.Error("[CodingAgentGateway] 配置错误: " + e)
		}
		panic("配置校验失败，请检查环境变量或 .env 文件")
	}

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
		gitService = service.NewGitHubGitService(log, appConfig)
		log.Info("[CodingAgentGateway] 使用 GitHub Git 服务")
	}

	// 创建会话服务
	sessionService = service.NewSessionService(log)

	// 初始化 SQLite 数据库（使用 RootDir）
	var err error
	sqliteDB, err = gwimpls.NewSqliteDB(appConfig.RootDir)
	if err != nil {
		log.Error("[CodingAgentGateway] SQLite 数据库初始化失败: " + err.Error())
		sqliteDB = nil
	} else {
		log.Info("[CodingAgentGateway] SQLite 数据库已初始化")
	}

	// 创建存储层实现
	var userStore *gwimpls.SqliteUserStore
	var templateStore *gwimpls.SqliteTemplateStore
	var projectStore *gwimpls.SqliteProjectStore
	var appStore *gwimpls.SqliteApplicationStore

	if sqliteDB != nil {
		userStore = gwimpls.NewSqliteUserStore(sqliteDB)
		templateStore = gwimpls.NewSqliteTemplateStore(sqliteDB)
		projectStore = gwimpls.NewSqliteProjectStore(sqliteDB)
		appStore = gwimpls.NewSqliteApplicationStore(sqliteDB)
	}

	// 创建用户服务
	if userStore != nil {
		userService = service.NewUserService(log, userStore)
	} else {
		log.Warn("[CodingAgentGateway] 用户服务降级模式（无数据库）")
		userService = service.NewUserService(log, nil)
	}
	log.Info("[CodingAgentGateway] 用户服务已初始化")

	// 创建模板服务
	templateService = service.NewTemplateService(log, userService, templateStore)
	log.Info("[CodingAgentGateway] 模板服务已初始化，根目录: " + templateService.GetRootDir())

	// 创建预览服务
	previewService = service.NewPreviewService(log)
	log.Info("[CodingAgentGateway] 预览服务已初始化")

	// 创建项目服务
	if projectStore != nil && appStore != nil {
		projectService = service.NewProjectService(log, projectStore, appStore)
		log.Info("[CodingAgentGateway] 项目服务已初始化")
	} else {
		log.Warn("[CodingAgentGateway] 项目服务未初始化（数据库不可用）")
	}

	// 创建应用服务
	if appStore != nil {
		applicationService = service.NewApplicationService(log, appStore)
		log.Info("[CodingAgentGateway] 应用服务已初始化")
	} else {
		log.Warn("[CodingAgentGateway] 应用服务未初始化（数据库不可用）")
	}

	// 创建 Token 缓存服务
	tokenCacheService = service.NewTokenCacheService(log)
	log.Info("[CodingAgentGateway] Token 缓存服务已初始化")
}
