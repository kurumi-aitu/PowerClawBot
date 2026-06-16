package main

import (
	"context"
	"os"
	"path/filepath"
	"power-claw-bot/coding_agent_gateway/config"
	gwimpls "power-claw-bot/coding_agent_gateway/impls/sqlite"
	"power-claw-bot/coding_agent_gateway/interfaces"
	"power-claw-bot/coding_agent_gateway/service"
	commonInterfaces "power-claw-bot/common/interfaces"

	"power-claw-bot/logger"

	"github.com/firasdarwish/ore"
)

// appConfig 全局配置实例
var appConfig *config.Config

// sqliteDB 全局 SQLite 数据库实例（需要在 shutdownModules 中关闭）
var sqliteDB *gwimpls.SqliteDB

// getExeDir 获取当前可执行文件所在目录
func getExeDir() string {
	exePath, err := os.Executable()
	if err != nil {
		return "."
	}
	return filepath.Dir(exePath)
}

// registerServices 注册所有服务
func registerServices() {
	// 获取 exe 所在目录
	exeDir := getExeDir()

	// 直接创建日志服务，使用 exe 所在目录作为根目录
	log := logger.NewLogger(exeDir)

	// 手动注册日志服务到 ore 容器
	ore.RegisterFunc[commonInterfaces.ILogger](
		ore.Singleton,
		func(ctx context.Context) (commonInterfaces.ILogger, context.Context) {
			return log, ctx
		},
	)

	// 注册日志回调，同时输出到标准输出
	log.RegisterCallback(func(message string) {
		os.Stdout.WriteString(message)
	})

	// 从 exe 同级目录的 .env 文件加载环境变量（仅当环境变量未设置时生效）
	config.LoadEnvFile()

	// 加载并校验配置
	warnings, errors := config.Load().Validate()
	appConfig = config.Get()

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
	var gitService interfaces.IGitService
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

	// 注册 Git 服务到 ore 容器
	ore.RegisterFunc[interfaces.IGitService](
		ore.Singleton,
		func(ctx context.Context) (interfaces.IGitService, context.Context) {
			return gitService, ctx
		},
	)

	// 创建会话服务
	sessionService := service.NewSessionService(log)

	// 注册会话服务到 ore 容器
	ore.RegisterFunc[interfaces.ISessionService](
		ore.Singleton,
		func(ctx context.Context) (interfaces.ISessionService, context.Context) {
			return sessionService, ctx
		},
	)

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
	var userService *service.UserService
	if userStore != nil {
		userService = service.NewUserService(log, userStore)
	} else {
		log.Warn("[CodingAgentGateway] 用户服务降级模式（无数据库）")
		userService = service.NewUserService(log, nil)
	}
	log.Info("[CodingAgentGateway] 用户服务已初始化")

	// 注册用户服务到 ore 容器
	ore.RegisterFunc[interfaces.IUserService](
		ore.Singleton,
		func(ctx context.Context) (interfaces.IUserService, context.Context) {
			return userService, ctx
		},
	)

	// 创建模板服务
	templateService := service.NewTemplateService(log, templateStore)
	log.Info("[CodingAgentGateway] 模板服务已初始化，根目录: " + templateService.GetRootDir())

	// 注册模板服务到 ore 容器
	ore.RegisterFunc[interfaces.ITemplateService](
		ore.Singleton,
		func(ctx context.Context) (interfaces.ITemplateService, context.Context) {
			return templateService, ctx
		},
	)

	// 创建预览服务
	previewService := service.NewPreviewService(log)
	log.Info("[CodingAgentGateway] 预览服务已初始化")

	// 注册预览服务到 ore 容器
	ore.RegisterFunc[interfaces.IPreviewService](
		ore.Singleton,
		func(ctx context.Context) (interfaces.IPreviewService, context.Context) {
			return previewService, ctx
		},
	)

	// 创建项目服务
	var projectService *service.ProjectService
	if projectStore != nil && appStore != nil {
		projectService = service.NewProjectService(log, projectStore, appStore)
		log.Info("[CodingAgentGateway] 项目服务已初始化")
	} else {
		log.Warn("[CodingAgentGateway] 项目服务未初始化（数据库不可用）")
	}

	// 注册项目服务到 ore 容器
	ore.RegisterFunc[interfaces.IProjectService](
		ore.Singleton,
		func(ctx context.Context) (interfaces.IProjectService, context.Context) {
			return projectService, ctx
		},
	)

	// 创建应用服务
	var applicationService *service.ApplicationService
	if appStore != nil {
		applicationService = service.NewApplicationService(log, appStore)
		// 注入依赖：Git 服务（用于删除工作空间和远程仓库）
		applicationService.SetGitService(gitService)
		// 注入依赖：会话服务（用于清除会话缓存）
		applicationService.SetSessionService(sessionService)
		// 注入依赖：预览服务（用于删除预览）
		applicationService.SetPreviewService(previewService)
		log.Info("[CodingAgentGateway] 应用服务已初始化")
	} else {
		log.Warn("[CodingAgentGateway] 应用服务未初始化（数据库不可用）")
	}

	// 注册应用服务到 ore 容器
	ore.RegisterFunc[interfaces.IApplicationService](
		ore.Singleton,
		func(ctx context.Context) (interfaces.IApplicationService, context.Context) {
			return applicationService, ctx
		},
	)

	// 创建 Token 缓存服务
	tokenCacheService := service.NewTokenCacheService(log)

	// 设置用户服务（用于从 gateway 获取用户信息）
	tokenCacheService.SetUserService(userService)
	log.Info("[CodingAgentGateway] Token 缓存服务已初始化")

	// 注册 Token 缓存服务到 ore 容器
	ore.RegisterFunc[interfaces.ITokenCacheService](
		ore.Singleton,
		func(ctx context.Context) (interfaces.ITokenCacheService, context.Context) {
			return tokenCacheService, ctx
		},
	)
}
