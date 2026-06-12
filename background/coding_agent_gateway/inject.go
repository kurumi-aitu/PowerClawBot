package main

import (
	"fmt"
	"os"
	"path/filepath"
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

// sqliteDB 全局 SQLite 数据库实例
var sqliteDB *gwimpls.SqliteDB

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

	// 初始化 SQLite 数据库
	sqliteDB, err = gwimpls.NewSqliteDB(baseDir)
	if err != nil {
		log.Error("[CodingAgentGateway] SQLite 数据库初始化失败: " + err.Error())
		// 降级处理：不使用数据库
		sqliteDB = nil
	} else {
		log.Info("[CodingAgentGateway] SQLite 数据库已初始化: " + filepath.Join(baseDir, "users", "coding_agent.db"))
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
		// 降级：传 nil，UserService 内部会处理
		log.Warn("[CodingAgentGateway] 用户服务降级模式（无数据库）")
		userService = service.NewUserService(log, nil)
	}
	log.Info("[CodingAgentGateway] 用户服务已初始化")

	// 创建模板服务
	templateService = service.NewTemplateService(log, baseDir, userService, templateStore)
	log.Info("[CodingAgentGateway] 模板服务已初始化，用户目录: " + templateService.GetUsersDir())

	// 创建预览服务（与 API 服务同域）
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

	_ = fmt.Sprintf("baseDir: %s", baseDir)
}
