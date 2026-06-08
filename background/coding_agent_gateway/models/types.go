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
	// 工作目录路径
	WorkspacePath string `json:"workspacePath" binding:"required"`
	// tag 名称
	Name string `json:"name" binding:"required"`
	// tag 描述（可选）
	Message string `json:"message"`
}

// CreateCommitRequest 创建提交请求
type CreateCommitRequest struct {
	// 工作目录路径
	WorkspacePath string `json:"workspacePath" binding:"required"`
	// 提交消息
	Message string `json:"message" binding:"required"`
}
