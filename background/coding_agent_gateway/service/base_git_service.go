package service

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/common/interfaces"
	"strings"
	"time"
)

// BaseGitService Git 服务基础实现
// 包含所有 Git 平台共用的方法，各平台服务通过嵌入此结构体复用代码
type BaseGitService struct {
	Logger         interfaces.ILogger
	Config         *config.Config
	ServiceName    string                                  // 服务名称，用于日志前缀
	Client         *http.Client                            // HTTP 客户端（供远程 API 调用）
	GetAuthPushURL func(workspacePath string) (string, error) // 获取带认证的推送 URL（各平台实现不同）
}

// ==================== 仓库管理 ====================

// DeleteWorkspace 删除本地工作空间目录
func (b *BaseGitService) DeleteWorkspace(workspacePath string) error {
	// 安全检查：确保路径在 RootDir 内
	cfg := b.Config
	cleanWorkspace := filepath.Clean(workspacePath)
	cleanRootDir := filepath.Clean(cfg.RootDir)
	if !strings.HasPrefix(cleanWorkspace, cleanRootDir+string(os.PathSeparator)) && cleanWorkspace != cleanRootDir {
		return fmt.Errorf("非法路径: 不允许删除工作空间外的目录")
	}

	if err := os.RemoveAll(workspacePath); err != nil {
		return fmt.Errorf("删除工作空间失败: %w", err)
	}
	b.Logger.Info(fmt.Sprintf("[%s] 工作空间已删除: path=%s", b.ServiceName, workspacePath))
	return nil
}

// GetRemoteURL 获取远程仓库 URL
func (b *BaseGitService) GetRemoteURL(workspacePath string) (string, error) {
	output, err := b.RunGitOutput(workspacePath, "remote", "get-url", "origin")
	if err != nil {
		return "", fmt.Errorf("获取远程仓库 URL 失败: %w", err)
	}
	return strings.TrimSpace(output), nil
}

// ==================== 快照管理（Tag）====================

// CreateTag 创建 git tag（快照）
// 仅创建本地 tag，不自动推送远程；调用方需自行调用 PushTag 推送
func (b *BaseGitService) CreateTag(workspacePath, name, message string) error {
	args := []string{"tag", "-a", name}
	if message != "" {
		args = append(args, "-m", message)
	} else {
		args = append(args, "-m", fmt.Sprintf("快照: %s", name))
	}

	if err := b.RunGit(workspacePath, args...); err != nil {
		return fmt.Errorf("创建快照失败: %w", err)
	}

	b.Logger.Info(fmt.Sprintf("[%s] 快照已创建: name=%s, workspace=%s", b.ServiceName, name, workspacePath))
	return nil
}

// ListTags 列出所有 git tag（快照列表）
func (b *BaseGitService) ListTags(workspacePath string) ([]models.Snapshot, error) {
	output, err := b.RunGitOutput(workspacePath,
		"tag", "-l",
		"--sort=-creatordate",
		"--format=%(refname:short)|%(creatordate:iso-strict)|%(objectname:short)|%(subject)",
	)
	if err != nil {
		return nil, fmt.Errorf("获取快照列表失败: %w", err)
	}

	// 获取远程 tag 列表
	remoteTagsOutput, _ := b.RunGitOutput(workspacePath, "ls-remote", "--tags", "origin")
	remoteTags := make(map[string]bool)
	if remoteTagsOutput != "" {
		for _, line := range strings.Split(remoteTagsOutput, "\n") {
			line = strings.TrimSpace(line)
			if line == "" {
				continue
			}
			parts := strings.Fields(line)
			if len(parts) >= 2 {
				// 提取 tag 名称（去掉 refs/tags/ 前缀）
				tagName := strings.TrimPrefix(parts[1], "refs/tags/")
				// 去掉可能的 ^{} 后缀（轻量级 tag 的解引用）
				tagName = strings.TrimSuffix(tagName, "^{}")
				remoteTags[tagName] = true
			}
		}
	}

	var snapshots []models.Snapshot
	lines := strings.Split(strings.TrimSpace(output), "\n")
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}

		parts := strings.SplitN(line, "|", 4)
		if len(parts) < 4 {
			continue
		}

		createdAt, err := time.Parse(time.RFC3339, parts[1])
		if err != nil {
			b.Logger.Warn(fmt.Sprintf("[%s] 解析 tag 时间失败: %s, %v", b.ServiceName, parts[1], err))
		}

		// 判断 tag 是否已推送到远程
		isPushed := remoteTags[parts[0]]

		snapshots = append(snapshots, models.Snapshot{
			Name:       parts[0],
			CreatedAt:  createdAt,
			CommitHash: parts[2],
			Message:    parts[3],
			IsPushed:   isPushed,
		})
	}

	return snapshots, nil
}

// DeleteTag 删除 git tag（删除快照）
func (b *BaseGitService) DeleteTag(workspacePath, name string) error {
	if err := b.RunGit(workspacePath, "tag", "-d", name); err != nil {
		return fmt.Errorf("删除快照失败: %w", err)
	}

	b.Logger.Info(fmt.Sprintf("[%s] 快照已删除: name=%s, workspace=%s", b.ServiceName, name, workspacePath))
	return nil
}

// DeleteRemoteTag 删除远程 git tag
func (b *BaseGitService) DeleteRemoteTag(workspacePath, name string) error {
	if err := b.RunGit(workspacePath, "push", "origin", "--delete", name); err != nil {
		return fmt.Errorf("删除远程快照失败: %w", err)
	}

	b.Logger.Info(fmt.Sprintf("[%s] 远程快照已删除: name=%s, workspace=%s", b.ServiceName, name, workspacePath))
	return nil
}

// PushTag 推送 git tag 到远程
func (b *BaseGitService) PushTag(workspacePath, name string) error {
	if err := b.RunGit(workspacePath, "push", "origin", name); err != nil {
		return fmt.Errorf("推送快照到远程失败: %w", err)
	}

	b.Logger.Info(fmt.Sprintf("[%s] 快照已推送到远程: name=%s, workspace=%s", b.ServiceName, name, workspacePath))
	return nil
}

// ==================== 提交管理 ====================

// CommitAll 提交所有更改（不推送）
func (b *BaseGitService) CommitAll(workspacePath, message string) error {
	if err := b.RunGit(workspacePath, "add", "-A"); err != nil {
		return fmt.Errorf("git add 失败: %w", err)
	}

	if err := b.RunGit(workspacePath, "commit", "-m", message); err != nil {
		return fmt.Errorf("git commit 失败: %w", err)
	}

	b.Logger.Info(fmt.Sprintf("[%s] 提交已完成: message=%s, workspace=%s", b.ServiceName, message, workspacePath))
	return nil
}

// HasChanges 检查工作目录是否有未提交的更改
func (b *BaseGitService) HasChanges(workspacePath string) (bool, error) {
	output, err := b.RunGitOutput(workspacePath, "status", "--porcelain")
	if err != nil {
		return false, fmt.Errorf("检查变更状态失败: %w", err)
	}
	return strings.TrimSpace(output) != "", nil
}

// CommitAndPush 提交所有更改并推送到远程
func (b *BaseGitService) CommitAndPush(workspacePath, message string) error {
	return b.CommitAndPushHelper(workspacePath, message, b.GetAuthPushURL)
}

// Push 推送本地提交到远程
func (b *BaseGitService) Push(workspacePath string) error {
	return b.PushHelper(workspacePath, b.GetAuthPushURL)
}

// GetOwner 从 GIT_BASE_URL 配置中提取所有者（用户名/组织名）
// 即 URL 路径的最后一段，如 https://github.com/myorg -> myorg
func (b *BaseGitService) GetOwner() string {
	if b.Config.GitBaseURL != "" {
		parts := strings.Split(strings.TrimRight(b.Config.GitBaseURL, "/"), "/")
		if len(parts) > 0 {
			return parts[len(parts)-1]
		}
	}
	return ""
}

// ==================== 远程 API 通用辅助 ====================

// apiGet 发送 GET 请求并返回状态码
func (b *BaseGitService) apiGet(url string, headers map[string]string) (int, []byte, error) {
	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return 0, nil, fmt.Errorf("创建请求失败: %w", err)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := b.Client.Do(req)
	if err != nil {
		return 0, nil, fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, body, nil
}

// apiDelete 发送 DELETE 请求并返回状态码
func (b *BaseGitService) apiDelete(url string, headers map[string]string) (int, []byte, error) {
	req, err := http.NewRequest("DELETE", url, nil)
	if err != nil {
		return 0, nil, fmt.Errorf("创建请求失败: %w", err)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := b.Client.Do(req)
	if err != nil {
		return 0, nil, fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, body, nil
}

// apiPostJSON 发送 POST JSON 请求并返回状态码
func (b *BaseGitService) apiPostJSON(url string, payload interface{}, headers map[string]string) (int, []byte, error) {
	jsonData, err := json.Marshal(payload)
	if err != nil {
		return 0, nil, fmt.Errorf("序列化请求失败: %w", err)
	}
	req, err := http.NewRequest("POST", url, strings.NewReader(string(jsonData)))
	if err != nil {
		return 0, nil, fmt.Errorf("创建请求失败: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := b.Client.Do(req)
	if err != nil {
		return 0, nil, fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, body, nil
}

// GetHistory 获取提交历史
func (b *BaseGitService) GetHistory(workspacePath string, limit int) ([]models.CommitHistory, error) {
	if limit <= 0 {
		limit = 50
	}

	// 先 fetch 远程分支信息，确保远程跟踪分支是最新的
	b.RunGit(workspacePath, "fetch", "origin")

	output, err := b.RunGitOutput(workspacePath,
		"log",
		"--format=%H|%h|%ai|%an|%s",
		"-n", fmt.Sprintf("%d", limit),
	)
	if err != nil {
		return nil, fmt.Errorf("获取提交历史失败: %w", err)
	}

	// 获取远程分支的最新 commit hash（使用当前分支的远程跟踪分支）
	remoteHead := ""
	branchName, _ := b.RunGitOutput(workspacePath, "rev-parse", "--abbrev-ref", "HEAD")
	branchName = strings.TrimSpace(branchName)
	if branchName != "" {
		remoteRef := fmt.Sprintf("refs/remotes/origin/%s", branchName)
		remoteOutput, err := b.RunGitOutput(workspacePath, "rev-parse", remoteRef)
		if err == nil {
			remoteHead = strings.TrimSpace(remoteOutput)
		}
	}

	var history []models.CommitHistory
	lines := strings.Split(strings.TrimSpace(output), "\n")

	// 构建历史记录
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}

		parts := strings.SplitN(line, "|", 5)
		if len(parts) < 5 {
			continue
		}

		createdAt, err := time.Parse("2006-01-02 15:04:05 -0700", parts[2])
		if err != nil {
			b.Logger.Warn(fmt.Sprintf("[%s] 解析提交时间失败: %s, %v", b.ServiceName, parts[2], err))
		}

		// 判断是否已推送：如果远程分支存在，检查该 commit 是否是远程分支的祖先
		isPushed := false
		if remoteHead != "" {
			isPushed = b.IsCommitPushed(workspacePath, parts[0], remoteHead)
		}

		history = append(history, models.CommitHistory{
			Hash:      parts[1],
			FullHash:  parts[0],
			Message:   parts[4],
			Author:    parts[3],
			CreatedAt: createdAt,
			IsPushed:  isPushed,
		})
	}

	return history, nil
}

// ==================== 内部辅助方法 ====================

// HasRemoteBranch 检查是否有远程分支
func (b *BaseGitService) HasRemoteBranch(workspacePath string) bool {
	// 获取当前分支名
	branchName, err := b.RunGitOutput(workspacePath, "rev-parse", "--abbrev-ref", "HEAD")
	if err != nil {
		return false
	}
	branchName = strings.TrimSpace(branchName)

	// 检查远程是否有该分支
	_, err = b.RunGitOutput(workspacePath, "rev-parse", "--verify", "refs/remotes/origin/"+branchName)
	return err == nil
}

// IsCommitPushed 判断提交是否已推送到远程
func (b *BaseGitService) IsCommitPushed(workspacePath, commitHash, remoteHead string) bool {
	if remoteHead == "" {
		return false
	}

	// 方法1：使用 merge-base --is-ancestor 检查
	err := b.RunGit(workspacePath, "merge-base", "--is-ancestor", commitHash, remoteHead)
	if err == nil {
		return true
	}

	// 方法2：检查远程分支是否包含该 commit
	output, err := b.RunGitOutput(workspacePath, "branch", "-r", "--contains", commitHash)
	if err == nil && strings.TrimSpace(output) != "" {
		return true
	}

	return false
}

// CloneRepo 克隆远程仓库（5 分钟超时）
func (b *BaseGitService) CloneRepo(remoteURL, workspacePath string) error {
	// 确保父目录存在
	parentDir := filepath.Dir(workspacePath)
	if err := os.MkdirAll(parentDir, 0755); err != nil {
		return fmt.Errorf("创建父目录失败: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	cmd := exec.CommandContext(ctx, "git", "clone", remoteURL, workspacePath)
	output, err := cmd.CombinedOutput()
	if ctx.Err() == context.DeadlineExceeded {
		return fmt.Errorf("克隆超时（超过 5 分钟）")
	}
	if err != nil {
		return fmt.Errorf("克隆失败: %s", string(output))
	}

	b.Logger.Info(fmt.Sprintf("[%s] 仓库已克隆: %s -> %s", b.ServiceName, remoteURL, workspacePath))
	return nil
}

// InitLocalRepo 初始化本地仓库并关联远程
func (b *BaseGitService) InitLocalRepo(workspacePath, remoteURL string) error {
	if err := os.MkdirAll(workspacePath, 0755); err != nil {
		return fmt.Errorf("创建工作目录失败: %w", err)
	}

	if err := b.RunGit(workspacePath, "init"); err != nil {
		return fmt.Errorf("git init 失败: %w", err)
	}

	if err := b.RunGit(workspacePath, "remote", "add", "origin", remoteURL); err != nil {
		return fmt.Errorf("添加远程仓库失败: %w", err)
	}

	b.Logger.Info(fmt.Sprintf("[%s] 本地仓库已初始化: path=%s, remote=%s", b.ServiceName, workspacePath, remoteURL))
	return nil
}

// EnsureRemoteConfig 确保远程配置正确
func (b *BaseGitService) EnsureRemoteConfig(workspacePath, remoteURL string) {
	// 先检查是否有 origin 远程仓库
	_, err := b.RunGitOutput(workspacePath, "remote", "get-url", "origin")
	if err != nil {
		// 远程仓库不存在，添加它
		b.RunGit(workspacePath, "remote", "add", "origin", remoteURL)
	} else {
		// 远程仓库存在，更新 URL
		b.RunGit(workspacePath, "remote", "set-url", "origin", remoteURL)
	}
}

// ConfigureGitUser 配置 git 用户信息
func (b *BaseGitService) ConfigureGitUser(workspacePath string) {
	if b.Config.GitUserName != "" {
		b.RunGit(workspacePath, "config", "user.name", b.Config.GitUserName)
	}
	if b.Config.GitEmail != "" {
		b.RunGit(workspacePath, "config", "user.email", b.Config.GitEmail)
	}
}

// RunGit 执行 git 命令（不关心输出，默认 2 分钟超时）
func (b *BaseGitService) RunGit(workspacePath string, args ...string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	cmd := exec.CommandContext(ctx, "git", args...)
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if ctx.Err() == context.DeadlineExceeded {
		b.Logger.Error(fmt.Sprintf("[%s] git 命令超时: git %s", b.ServiceName, strings.Join(args, " ")))
		return fmt.Errorf("git %s 超时（超过 2 分钟）", strings.Join(args, " "))
	}
	if err != nil {
		b.Logger.Error(fmt.Sprintf("[%s] git 命令执行失败: git %s, output: %s, error: %v",
			b.ServiceName, strings.Join(args, " "), string(output), err))
		return fmt.Errorf("git %s 失败: %s", strings.Join(args, " "), strings.TrimSpace(string(output)))
	}
	return nil
}

// RunGitOutput 执行 git 命令并返回输出（默认 2 分钟超时）
func (b *BaseGitService) RunGitOutput(workspacePath string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	cmd := exec.CommandContext(ctx, "git", args...)
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if ctx.Err() == context.DeadlineExceeded {
		b.Logger.Error(fmt.Sprintf("[%s] git 命令超时: git %s", b.ServiceName, strings.Join(args, " ")))
		return "", fmt.Errorf("git %s 超时（超过 2 分钟）", strings.Join(args, " "))
	}
	if err != nil {
		b.Logger.Error(fmt.Sprintf("[%s] git 命令执行失败: git %s, output: %s, error: %v",
			b.ServiceName, strings.Join(args, " "), string(output), err))
		return "", fmt.Errorf("git %s 失败: %s", strings.Join(args, " "), strings.TrimSpace(string(output)))
	}
	return string(output), nil
}

// ==================== 需要各平台实现的方法（接口）====================

// CommitAndPushHelper 提交并推送的通用实现
// 各平台的 CommitAndPush 方法可以调用此辅助函数
func (b *BaseGitService) CommitAndPushHelper(workspacePath, message string, getAuthPushURL func(string) (string, error)) error {
	// 先 add 所有更改
	if err := b.RunGit(workspacePath, "add", "-A"); err != nil {
		return fmt.Errorf("git add 失败: %w", err)
	}

	// 再 commit
	if err := b.RunGit(workspacePath, "commit", "-m", message); err != nil {
		return fmt.Errorf("git commit 失败: %w", err)
	}

	// 检查是否有远程分支
	hasRemoteBranch := b.HasRemoteBranch(workspacePath)

	// 推送到远程（使用带认证的 URL）
	pushURL, err := getAuthPushURL(workspacePath)
	if err != nil {
		return fmt.Errorf("获取推送 URL 失败: %w", err)
	}

	if !hasRemoteBranch {
		b.Logger.Info(fmt.Sprintf("[%s] 远程分支不存在，创建 master 分支并推送: workspace=%s", b.ServiceName, workspacePath))
		if pushURL != "" {
			if err := b.RunGit(workspacePath, "push", "-u", pushURL, "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := b.RunGit(workspacePath, "push", "-u", "origin", "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	} else {
		if pushURL != "" {
			if err := b.RunGit(workspacePath, "push", pushURL, "HEAD"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := b.RunGit(workspacePath, "push"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	}

	b.Logger.Info(fmt.Sprintf("[%s] 提交并推送已完成: message=%s, workspace=%s", b.ServiceName, message, workspacePath))
	return nil
}

// PushHelper 推送的通用实现
func (b *BaseGitService) PushHelper(workspacePath string, getAuthPushURL func(string) (string, error)) error {
	remoteURL, _ := b.GetRemoteURL(workspacePath)
	if remoteURL == "" {
		return fmt.Errorf("未配置远程仓库")
	}

	hasRemoteBranch := b.HasRemoteBranch(workspacePath)

	pushURL, err := getAuthPushURL(workspacePath)
	if err != nil {
		return fmt.Errorf("获取推送 URL 失败: %w", err)
	}

	if !hasRemoteBranch {
		b.Logger.Info(fmt.Sprintf("[%s] 远程分支不存在，创建 master 分支并推送: workspace=%s", b.ServiceName, workspacePath))
		if pushURL != "" {
			if err := b.RunGit(workspacePath, "push", "-u", pushURL, "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := b.RunGit(workspacePath, "push", "-u", "origin", "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	} else {
		if pushURL != "" {
			if err := b.RunGit(workspacePath, "push", pushURL, "HEAD"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := b.RunGit(workspacePath, "push"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	}

	b.Logger.Info(fmt.Sprintf("[%s] 推送完成: workspace=%s", b.ServiceName, workspacePath))
	return nil
}
