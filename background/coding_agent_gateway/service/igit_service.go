package service

import "power-claw-bot/coding_agent_gateway/models"

// IGitService git 操作服务接口
// 定义所有 git 相关操作的抽象接口
type IGitService interface {
	// ==================== 仓库管理 ====================

	// InitWorkspace 初始化工作空间
	// 创建目录、git init、配置用户信息、添加远程仓库
	// workspacePath: 本地工作空间路径
	// repoName: 仓库名称，会拼接到 GitBaseURL 后面形成完整的远程仓库地址
	InitWorkspace(workspacePath, repoName string) error

	// DeleteWorkspace 删除工作空间目录
	// workspacePath: 本地工作空间路径
	DeleteWorkspace(workspacePath string) error

	// GetRemoteURL 获取远程仓库 URL
	// workspacePath: 本地工作空间路径
	GetRemoteURL(workspacePath string) (string, error)

	// ==================== 快照管理（Tag）====================

	// CreateTag 创建 git tag（快照）
	// workspacePath: 本地工作空间路径
	// name: tag 名称
	// message: tag 描述信息
	CreateTag(workspacePath, name, message string) error

	// ListTags 列出所有 git tag（快照列表）
	// workspacePath: 本地工作空间路径
	ListTags(workspacePath string) ([]models.Snapshot, error)

	// DeleteTag 删除 git tag（删除快照）
	// workspacePath: 本地工作空间路径
	// name: tag 名称
	DeleteTag(workspacePath, name string) error

	// PushTag 推送 git tag 到远程
	// workspacePath: 本地工作空间路径
	// name: tag 名称
	PushTag(workspacePath, name string) error

	// ==================== 提交管理 ====================

	// CommitAll 提交所有更改（不推送）
	// workspacePath: 本地工作空间路径
	// message: 提交消息
	CommitAll(workspacePath, message string) error

	// HasChanges 检查工作目录是否有未提交的更改
	// workspacePath: 本地工作空间路径
	// 返回 true 表示有未提交的更改
	HasChanges(workspacePath string) (bool, error)

	// CommitAndPush 提交所有更改并推送到远程
	// workspacePath: 本地工作空间路径
	// message: 提交消息
	CommitAndPush(workspacePath, message string) error

	// Push 推送本地提交到远程
	// workspacePath: 本地工作空间路径
	Push(workspacePath string) error

	// ==================== 历史记录 ====================

	// GetHistory 获取提交历史
	// workspacePath: 本地工作空间路径
	// limit: 返回的记录数量，0 或负数使用默认值 50
	GetHistory(workspacePath string, limit int) ([]models.CommitHistory, error)
}
