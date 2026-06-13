package interfaces

import (
	"io"
	"net/http"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/coding_agent_gateway/models"
)

// InitStepEvent SSE 推送的步骤事件
type InitStepEvent struct {
	Step      string `json:"step"`
	Status    string `json:"status"`
	Message   string `json:"message,omitempty"`
	Error     string `json:"error,omitempty"`
	Timestamp string `json:"timestamp"`
}

// IConfigService 配置服务接口
type IConfigService interface {
	// Get 获取配置
	Get() *config.Config
	// GetRootDir 获取根目录
	GetRootDir() string
	// GetGatewayBaseURL 获取 gateway 基础 URL
	GetGatewayBaseURL() string
}

// ISessionService 会话服务接口
type ISessionService interface {
	// GetWorkspace 获取会话的工作空间信息
	GetWorkspace(sessionId, token string) (*models.SessionWorkspace, error)
	// GetWorkspaceFromCache 从缓存获取会话的工作空间信息
	GetWorkspaceFromCache(sessionId string) *models.SessionWorkspace
	// InvalidateCache 使指定会话的缓存失效
	InvalidateCache(sessionId string)
	// Close 关闭服务，释放资源
	Close()
}

// IUserService 用户服务接口
type IUserService interface {
	// GetUserInfoByToken 通过 token 从 gateway 获取用户信息
	GetUserInfoByToken(token string) (*models.User, error)
	// GetUserById 通过用户 ID 获取用户信息
	GetUserById(userId string) (*models.User, error)
	// GetOrCreateUser 获取或创建用户
	GetOrCreateUser(userId string) (*models.User, error)
	// UpdateUserActive 更新用户最后活跃时间
	UpdateUserActive(userId string) error
}

// ITemplateService 模板服务接口
type ITemplateService interface {
	// SaveTemplate 保存用户上传的模板文件
	SaveTemplate(userId, fileName, description string, reader io.Reader) error
	// ListTemplates 获取用户的模板列表
	ListTemplates(userId string) ([]models.TemplateInfo, error)
	// GetTemplate 获取用户的第一个模板信息
	GetTemplate(userId string) (*models.TemplateInfo, error)
	// HasTemplate 检查用户是否有模板
	HasTemplate(userId string) bool
	// GetTemplatePath 获取用户模板文件的完整路径
	GetTemplatePath(userId string) string
	// DeleteTemplate 删除用户的指定模板
	DeleteTemplate(userId, templateId string) error
	// DeleteAllTemplates 删除用户的所有模板
	DeleteAllTemplates(userId string) error
	// CheckWorkspaceInit 检查工作空间是否已初始化
	CheckWorkspaceInit(workspacePath string) bool
	// GetWorkspaceInitStatus 获取工作空间初始化状态
	GetWorkspaceInitStatus(sessionId, workspacePath string) *models.WorkspaceInitStatus
	// GetInitStatus 获取初始化任务状态
	GetInitStatus(sessionId string) *models.InitStatus
	// StartInitTask 启动初始化任务
	StartInitTask(sessionId, userId, workspacePath string) error
	// RunInitTaskWithSSE 启动初始化任务并通过回调推送步骤事件
	RunInitTaskWithSSE(sessionId, userId, workspacePath string, onStep func(InitStepEvent)) error
	// BuildProjectForSession 为指定会话构建项目
	BuildProjectForSession(workspacePath, packageManager string) error
	// GetRootDir 获取根目录
	GetRootDir() string
	// GetTemplatesDir 获取模板目录
	GetTemplatesDir() string
}

// IProjectService 项目服务接口
type IProjectService interface {
	// CreateProject 创建项目
	CreateProject(userId, name, description string) (*models.Project, error)
	// ListProjects 获取用户的项目列表
	ListProjects(userId string) ([]*models.Project, error)
	// GetProject 获取项目详情
	GetProject(userId, projectId string) (*models.Project, error)
	// UpdateProject 更新项目信息（name/description 为 nil 表示不更新）
	UpdateProject(userId, projectId string, name, description *string) (*models.Project, error)
	// DeleteProject 删除项目
	DeleteProject(userId, projectId string, force bool) error
	// CountProjects 统计用户项目数
	CountProjects(userId string) (int, error)
}

// IApplicationService 应用服务接口
type IApplicationService interface {
	// CreateApplication 创建应用
	CreateApplication(userId, projectId, username, projectName, name, remark, token string) (*models.Application, error)
	// ListApplications 获取项目下的应用列表
	ListApplications(userId, projectId string) ([]*models.Application, error)
	// GetApplication 获取应用详情
	GetApplication(userId, appId string) (*models.Application, error)
	// GetApplicationBySessionId 通过会话 ID 获取应用
	GetApplicationBySessionId(sessionId string) (*models.Application, error)
	// DeleteApplication 删除应用
	DeleteApplication(userId, appId string) error
	// UpdateTokenUsage 更新应用的 Token 使用量
	UpdateTokenUsage(userId, appId string, tokenUsage int64) error
	// SumTokenUsage 统计用户所有应用的 Token 总用量
	SumTokenUsage(userId string) (int64, error)
	// CountApplications 统计用户的应用数
	CountApplications(userId string) (int, error)
	// GetRecentActivity 获取用户最近活跃的应用列表
	GetRecentActivity(userId string, limit int) ([]*models.Application, error)
}

// IPreviewService 预览服务接口
type IPreviewService interface {
	// GetOrCreatePreview 获取或创建预览
	GetOrCreatePreview(sessionId, workspacePath string) (*models.PreviewInfo, error)
	// DeletePreview 删除预览
	DeletePreview(sessionId string)
	// MountMainFrontend 挂载主前端
	MountMainFrontend(distPath string) error
	// GetHandler 获取 HTTP handler
	GetHandler() http.Handler
	// GetPreviewHandler 获取预览 handler
	GetPreviewHandler(previewId string) http.Handler
}

// ITokenCacheService Token 缓存服务接口
type ITokenCacheService interface {
	// GetToken 获取缓存的 token
	GetToken() (string, error)
	// GetUserByToken 通过 token 获取用户信息
	GetUserByToken(token string) (*models.User, error)
	// SetToken 缓存 token 和用户信息
	SetToken(token string, user *models.User)
	// InvalidateToken 使 token 缓存失效
	InvalidateToken(token string)
	// CleanExpired 清理过期缓存
	CleanExpired()
	// Close 关闭服务，释放资源
	Close()
}

// IGitService Git 操作服务接口
type IGitService interface {
	// InitWorkspace 初始化工作空间
	InitWorkspace(workspacePath, repoName string) error
	// DeleteWorkspace 删除工作空间目录
	DeleteWorkspace(workspacePath string) error
	// GetRemoteURL 获取远程仓库 URL
	GetRemoteURL(workspacePath string) (string, error)
	// CreateTag 创建 git tag（快照）
	CreateTag(workspacePath, name, message string) error
	// ListTags 列出所有 git tag（快照列表）
	ListTags(workspacePath string) ([]models.Snapshot, error)
	// DeleteTag 删除 git tag（删除本地快照）
	DeleteTag(workspacePath, name string) error
	// DeleteRemoteTag 删除远程 git tag
	DeleteRemoteTag(workspacePath, name string) error
	// PushTag 推送 git tag 到远程
	PushTag(workspacePath, name string) error
	// CommitAll 提交所有更改（不推送）
	CommitAll(workspacePath, message string) error
	// HasChanges 检查工作目录是否有未提交的更改
	HasChanges(workspacePath string) (bool, error)
	// CommitAndPush 提交所有更改并推送到远程
	CommitAndPush(workspacePath, message string) error
	// Push 推送本地提交到远程
	Push(workspacePath string) error
	// GetHistory 获取提交历史
	GetHistory(workspacePath string, limit int) ([]models.CommitHistory, error)
}
