package service

import (
	"fmt"
	"os/exec"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/common/interfaces"
	"strings"
	"time"
)

// GitService git 操作服务
// 封装 git 命令调用，提供快照（tag）和历史（commit）管理能力
type GitService struct {
	logger interfaces.ILogger
}

// NewGitService 创建 git 服务实例
func NewGitService(logger interfaces.ILogger) *GitService {
	return &GitService{
		logger: logger,
	}
}

// CreateTag 创建 git tag（快照）
// 执行命令: git tag -a <name> -m <message>
func (g *GitService) CreateTag(workspacePath, name, message string) error {
	args := []string{"tag", "-a", name}
	if message != "" {
		args = append(args, "-m", message)
	} else {
		args = append(args, "-m", fmt.Sprintf("快照: %s", name))
	}

	if err := g.runGit(workspacePath, args...); err != nil {
		return fmt.Errorf("创建 tag 失败: %w", err)
	}

	g.logger.Info(fmt.Sprintf("[GitService] 快照已创建: name=%s, workspace=%s", name, workspacePath))
	return nil
}

// ListTags 列出所有 git tag（快照列表）
// 执行命令: git tag -l --sort=-creatordate --format=%(refname:short)|%(creatordate:iso-strict)|%(objectname:short)|%(subject)
func (g *GitService) ListTags(workspacePath string) ([]models.Snapshot, error) {
	output, err := g.runGitOutput(workspacePath,
		"tag", "-l",
		"--sort=-creatordate",
		"--format=%(refname:short)|%(creatordate:iso-strict)|%(objectname:short)|%(subject)",
	)
	if err != nil {
		return nil, fmt.Errorf("获取 tag 列表失败: %w", err)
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

		createdAt, _ := time.Parse(time.RFC3339, parts[1])

		snapshots = append(snapshots, models.Snapshot{
			Name:       parts[0],
			Message:    parts[3],
			CreatedAt:  createdAt,
			CommitHash: parts[2],
		})
	}

	return snapshots, nil
}

// DeleteTag 删除 git tag（删除快照）
// 执行命令: git tag -d <name>
func (g *GitService) DeleteTag(workspacePath, name string) error {
	if err := g.runGit(workspacePath, "tag", "-d", name); err != nil {
		return fmt.Errorf("删除 tag 失败: %w", err)
	}

	g.logger.Info(fmt.Sprintf("[GitService] 快照已删除: name=%s, workspace=%s", name, workspacePath))
	return nil
}

// CommitAll 提交所有更改
// 执行命令: git add -A && git commit -m <message>
func (g *GitService) CommitAll(workspacePath, message string) error {
	// 先 add 所有更改
	if err := g.runGit(workspacePath, "add", "-A"); err != nil {
		return fmt.Errorf("git add 失败: %w", err)
	}

	// 再 commit
	if err := g.runGit(workspacePath, "commit", "-m", message); err != nil {
		return fmt.Errorf("git commit 失败: %w", err)
	}

	g.logger.Info(fmt.Sprintf("[GitService] 提交已完成: message=%s, workspace=%s", message, workspacePath))
	return nil
}

// HasChanges 检查工作目录是否有未提交的更改
// 执行命令: git status --porcelain，输出为空表示没有更改
func (g *GitService) HasChanges(workspacePath string) (bool, error) {
	output, err := g.runGitOutput(workspacePath, "status", "--porcelain")
	if err != nil {
		return false, fmt.Errorf("检查变更状态失败: %w", err)
	}
	return strings.TrimSpace(output) != "", nil
}

// CommitAndPush 提交所有更改并推送到远程
// 执行命令: git add -A && git commit -m <message> && git push
func (g *GitService) CommitAndPush(workspacePath, message string) error {
	// 先 add 所有更改
	if err := g.runGit(workspacePath, "add", "-A"); err != nil {
		return fmt.Errorf("git add 失败: %w", err)
	}

	// 再 commit
	if err := g.runGit(workspacePath, "commit", "-m", message); err != nil {
		return fmt.Errorf("git commit 失败: %w", err)
	}

	// 推送到远程
	if err := g.runGit(workspacePath, "push"); err != nil {
		return fmt.Errorf("git push 失败: %w", err)
	}

	g.logger.Info(fmt.Sprintf("[GitService] 提交并推送已完成: message=%s, workspace=%s", message, workspacePath))
	return nil
}

// GetHistory 获取提交历史
// 执行命令: git log --format=%H|%h|%ai|%an|%s -n <limit>
func (g *GitService) GetHistory(workspacePath string, limit int) ([]models.CommitHistory, error) {
	if limit <= 0 {
		limit = 50
	}

	output, err := g.runGitOutput(workspacePath,
		"log",
		"--format=%H|%h|%ai|%an|%s",
		fmt.Sprintf("-n %d", limit),
	)
	if err != nil {
		return nil, fmt.Errorf("获取提交历史失败: %w", err)
	}

	var history []models.CommitHistory
	lines := strings.Split(strings.TrimSpace(output), "\n")
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}

		parts := strings.SplitN(line, "|", 5)
		if len(parts) < 5 {
			continue
		}

		createdAt, _ := time.Parse("2006-01-02 15:04:05 -0700", parts[2])

		history = append(history, models.CommitHistory{
			Hash:      parts[1],
			Message:   parts[4],
			Author:    parts[3],
			CreatedAt: createdAt,
		})
	}

	return history, nil
}

// runGit 执行 git 命令（不关心输出）
func (g *GitService) runGit(workspacePath string, args ...string) error {
	cmd := exec.Command("git", args...)
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		g.logger.Error(fmt.Sprintf("[GitService] git 命令执行失败: git %s, output: %s, error: %v",
			strings.Join(args, " "), string(output), err))
		return fmt.Errorf("git %s 失败: %s", strings.Join(args, " "), strings.TrimSpace(string(output)))
	}
	return nil
}

// runGitOutput 执行 git 命令并返回输出
func (g *GitService) runGitOutput(workspacePath string, args ...string) (string, error) {
	cmd := exec.Command("git", args...)
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		g.logger.Error(fmt.Sprintf("[GitService] git 命令执行失败: git %s, output: %s, error: %v",
			strings.Join(args, " "), string(output), err))
		return "", fmt.Errorf("git %s 失败: %s", strings.Join(args, " "), strings.TrimSpace(string(output)))
	}
	return string(output), nil
}
