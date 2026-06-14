package models

import (
	"sync"
	"time"
)

// ==================== 用户/项目/应用 模型 ====================

// User 用户信息
type User struct {
	// 用户 ID
	UserId string `json:"userId"`
	// 用户名
	Username string `json:"username"`
	// 角色（admin/user）
	Role string `json:"role"`
	// 最后活跃时间
	LastActiveAt time.Time `json:"lastActiveAt"`
}

// Project 项目信息
type Project struct {
	// 项目 ID
	ProjectId string `json:"projectId"`
	// 用户 ID
	UserId string `json:"userId"`
	// 项目名称
	Name string `json:"name"`
	// 项目描述
	Description string `json:"description"`
	// 创建时间
	CreatedAt time.Time `json:"createdAt"`
	// 更新时间
	UpdatedAt time.Time `json:"updatedAt"`
}

// Application 应用信息
type Application struct {
	// 应用 ID
	AppId string `json:"appId"`
	// 项目 ID
	ProjectId string `json:"projectId"`
	// 用户 ID
	UserId string `json:"userId"`
	// 应用名称
	Name string `json:"name"`
	// 备注
	Remark string `json:"remark"`
	// 会话 ID
	SessionId string `json:"sessionId"`
	// 工作空间目录（仅后端使用，不返回给前端）
	WorkspaceDir string `json:"-"`
	// 远程仓库名称（仅后端使用，不返回给前端）
	RepoName string `json:"-"`
	// 预览地址
	PreviewUrl string `json:"previewUrl"`
	// Token 使用量
	TokenUsage int64 `json:"tokenUsage"`
	// 创建时间
	CreatedAt time.Time `json:"createdAt"`
	// 更新时间
	UpdatedAt time.Time `json:"updatedAt"`
}

// ==================== 请求/响应 模型 ====================

// CreateProjectRequest 创建项目请求
type CreateProjectRequest struct {
	// 项目名称
	Name string `json:"name" binding:"required"`
	// 项目描述
	Description string `json:"description"`
}

// UpdateProjectRequest 更新项目请求
type UpdateProjectRequest struct {
	// 项目名称（nil 表示不更新，空指针表示清空）
	Name *string `json:"name"`
	// 项目描述（nil 表示不更新，空指针表示清空）
	Description *string `json:"description"`
}

// CreateApplicationRequest 创建应用请求
type CreateApplicationRequest struct {
	// 应用名称
	Name string `json:"name" binding:"required"`
	// 备注
	Remark string `json:"remark"`
}

// UpdateTokenUsageRequest 更新 Token 使用量请求
type UpdateTokenUsageRequest struct {
	// Token 使用量
	TokenUsage int64 `json:"tokenUsage" binding:"required"`
}

// StatsResponse 统计响应
type StatsResponse struct {
	// Token 总用量
	TotalTokenUsage int64 `json:"totalTokenUsage"`
	// 最近活跃应用列表
	RecentActivity []*Application `json:"recentActivity"`
	// 项目数
	ProjectCount int `json:"projectCount"`
	// 应用数
	AppCount int `json:"appCount"`
}

// ==================== 快照和历史相关 ====================

// Snapshot 快照信息（对应 git tag）
type Snapshot struct {
	// tag 名称
	Name string `json:"name"`
	// tag 描述
	Message string `json:"message"`
	// 创建时间
	CreatedAt time.Time `json:"createdAt"`
	// 关联的 commit hash
	CommitHash string `json:"commitHash"`
	// 是否已推送到远程
	IsPushed bool `json:"isPushed"`
}

// CommitHistory 提交历史记录
type CommitHistory struct {
	// commit hash（短格式）
	Hash string `json:"hash"`
	// 完整 commit hash
	FullHash string `json:"fullHash"`
	// 提交消息
	Message string `json:"message"`
	// 作者
	Author string `json:"author"`
	// 提交时间
	CreatedAt time.Time `json:"createdAt"`
	// 是否已推送到远程
	IsPushed bool `json:"isPushed"`
}

// CreateSnapshotRequest 创建快照请求
type CreateSnapshotRequest struct {
	// 会话 ID
	SessionId string `json:"sessionId" binding:"required"`
	// tag 名称
	Name string `json:"name" binding:"required"`
	// tag 描述（可选）
	Message string `json:"message"`
}

// CreateCommitRequest 创建提交请求
type CreateCommitRequest struct {
	// 会话 ID
	SessionId string `json:"sessionId" binding:"required"`
	// 提交消息
	Message string `json:"message" binding:"required"`
}

// InitSessionRequest 初始化会话请求
type InitSessionRequest struct {
	// 会话 ID
	SessionId string `json:"sessionId" binding:"required"`
	// 认证 token
	Token string `json:"token" binding:"required"`
}

// InitSessionResponse 初始化会话响应
type InitSessionResponse struct {
	// 工作空间目录路径
	WorkspaceDir string `json:"workspaceDir"`
}

// CreateRepoRequest 创建仓库请求
type CreateRepoRequest struct {
	// 会话 ID
	SessionId string `json:"sessionId" binding:"required"`
	// 仓库名称
	RepoName string `json:"repoName" binding:"required"`
}

// DeleteRepoRequest 删除仓库请求
type DeleteRepoRequest struct {
	// 会话 ID
	SessionId string `json:"sessionId" binding:"required"`
}

// ==================== 模板管理相关 ====================

// Template 模板信息（数据库存储）
type Template struct {
	// 模板 ID
	TemplateId string `json:"templateId"`
	// 用户 ID
	UserId string `json:"userId"`
	// 模板名称
	Name string `json:"name"`
	// 模板描述
	Description string `json:"description"`
	// 文件名
	FileName string `json:"fileName"`
	// 文件路径（服务器本地路径，不返回给前端）
	FilePath string `json:"-"`
	// 文件大小（字节）
	FileSize int64 `json:"fileSize"`
	// 创建时间
	CreatedAt time.Time `json:"createdAt"`
	// 更新时间
	UpdatedAt time.Time `json:"updatedAt"`
}

// TemplateInfo 模板信息（API 返回）
type TemplateInfo struct {
	// 模板 ID
	TemplateId string `json:"templateId"`
	// 模板名称
	Name string `json:"name"`
	// 模板描述
	Description string `json:"description"`
	// 模板文件名
	FileName string `json:"fileName"`
	// 文件大小（字节）
	Size int64 `json:"size"`
	// 上传时间
	UploadedAt time.Time `json:"uploadedAt"`
}

// InitStep 初始化步骤信息
type InitStep struct {
	// 步骤名称
	Step string `json:"step"`
	// 步骤状态: pending, running, completed, failed
	Status string `json:"status"`
	// 步骤消息
	Message string `json:"message,omitempty"`
	// 错误信息（失败时）
	Error string `json:"error,omitempty"`
	// 时间戳
	Timestamp time.Time `json:"timestamp"`
}

// InitStatus 初始化任务状态
type InitStatus struct {
	Mu sync.Mutex `json:"-"`
	// 任务 ID（与 sessionId 相同）
	TaskId string `json:"taskId"`
	// 会话 ID
	SessionId string `json:"sessionId"`
	// 任务状态: pending, running, completed, failed
	Status string `json:"status"`
	// 错误信息（失败时）
	Error string `json:"error,omitempty"`
	// 初始化步骤列表
	Steps []InitStep `json:"steps,omitempty"`
	// 创建时间
	CreatedAt time.Time `json:"createdAt"`
	// 完成时间
	CompletedAt *time.Time `json:"completedAt,omitempty"`
}

// WorkspaceInitStatus 工作空间初始化状态
type WorkspaceInitStatus struct {
	// 是否已初始化
	IsInited bool `json:"isInited"`
	// 是否有正在运行的初始化任务
	HasRunningTask bool `json:"hasRunningTask"`
	// 运行中的任务信息
	RunningTask *InitStatus `json:"runningTask,omitempty"`
}

// ==================== 会话相关 ====================

// SessionWorkspace 会话工作空间信息
type SessionWorkspace struct {
	// 工作空间目录路径
	WorkspaceDir string `json:"workspaceDir"`
}

// ==================== 预览相关 ====================

// PreviewInfo 预览信息
type PreviewInfo struct {
	// 预览 ID
	PreviewId string `json:"previewId"`
	// 预览 URL 路径（相对路径，前端拼接域名）
	URLPath string `json:"urlPath"`
	// 工作空间路径
	WorkspacePath string `json:"workspacePath"`
	// dist 目录路径
	DistPath string `json:"distPath"`
}

// ==================== 配置相关 ====================

// Config coding_agent_gateway 全局配置（用于接口返回）
type Config struct {
	// 根目录（所有数据存放位置）
	RootDir string
	// 服务端口
	Port int
	// 服务主机
	Host string
	// CORS 是否启用
	CorsEnabled bool
	// 主 gateway 服务地址
	GatewayBaseURL string
}
