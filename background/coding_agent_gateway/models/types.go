package models

import "time"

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
}

// CommitHistory 提交历史记录
type CommitHistory struct {
	// commit hash（短格式）
	Hash string `json:"hash"`
	// 提交消息
	Message string `json:"message"`
	// 作者
	Author string `json:"author"`
	// 提交时间
	CreatedAt time.Time `json:"createdAt"`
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

// TemplateInfo 模板信息
type TemplateInfo struct {
	// 模板文件名
	FileName string `json:"fileName"`
	// 备注
	Remark string `json:"remark,omitempty"`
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
