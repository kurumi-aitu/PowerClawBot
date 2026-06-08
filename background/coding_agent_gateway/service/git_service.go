package service

import (
	"fmt"
	"os"
	"os/exec"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/common/interfaces"
	"strings"
	"time"
)

// GitService git 操作服务
// 封装 git 命令调用，提供仓库管理、快照（tag）和历史（commit）管理能力
type GitService struct {
	logger interfaces.ILogger
	config *config.Config
}

// NewGitService 创建 git 服务实例
func NewGitService(logger interfaces.ILogger, cfg *config.Config) *GitService {
	return &GitService{
		logger: logger,
		config: cfg,
	}
}

// InitWorkspace 初始化工作空间（创建目录、git init、配置用户信息、添加远程仓库）
// repoName: 仓库名称，会拼接到 GitBaseURL 后面形成完整的远程仓库地址
// workspacePath: 本地工作空间路径
func (g *GitService) InitWorkspace(workspacePath, repoName string) error {
	// 创建工作目录（如果不存在）
	if err := os.MkdirAll(workspacePath, 0755); err != nil {
		return fmt.Errorf("创建工作目录失败: %w", err)
	}

	// 检查是否已经是 git 仓库
	if _, err := os.Stat(workspacePath + "/.git"); os.IsNotExist(err) {
		// 初始化 git 仓库
		if err := g.runGit(workspacePath, "init"); err != nil {
			return fmt.Errorf("git init 失败: %w", err)
		}
		g.logger.Info(fmt.Sprintf("[GitService] Git 仓库已初始化: path=%s", workspacePath))
	}

	// 配置用户信息
	if g.config.GitUserName != "" {
		if err := g.runGit(workspacePath, "config", "user.name", g.config.GitUserName); err != nil {
			return fmt.Errorf("配置 git user.name 失败: %w", err)
		}
	}
	if g.config.GitEmail != "" {
		if err := g.runGit(workspacePath, "config", "user.email", g.config.GitEmail); err != nil {
			return fmt.Errorf("配置 git user.email 失败: %w", err)
		}
	}

	// 添加远程仓库（如果配置了 GitBaseURL）
	if g.config.GitBaseURL != "" && repoName != "" {
		remoteURL := g.buildRemoteURL(repoName)
		// 先移除已有的 origin（如果存在）
		g.runGit(workspacePath, "remote", "remove", "origin")
		// 添加新的 origin
		if err := g.runGit(workspacePath, "remote", "add", "origin", remoteURL); err != nil {
			return fmt.Errorf("添加远程仓库失败: %w", err)
		}
		g.logger.Info(fmt.Sprintf("[GitService] 远程仓库已添加: url=%s", remoteURL))
	}

	return nil
}

// DeleteWorkspace 删除工作空间目录
func (g *GitService) DeleteWorkspace(workspacePath string) error {
	if err := os.RemoveAll(workspacePath); err != nil {
		return fmt.Errorf("删除工作空间失败: %w", err)
	}
	g.logger.Info(fmt.Sprintf("[GitService] 工作空间已删除: path=%s", workspacePath))
	return nil
}

// buildRemoteURL 构建远程仓库 URL
// 格式: {GitBaseURL}/{repoName}.git
func (g *GitService) buildRemoteURL(repoName string) string {
	baseURL := strings.TrimRight(g.config.GitBaseURL, "/")
	// 如果 repoName 已经包含 .git 后缀，不再添加
	if !strings.HasSuffix(repoName, ".git") {
		repoName = repoName + ".git"
	}
	return fmt.Sprintf("%s/%s", baseURL, repoName)
}

// GetRemoteURL 获取远程仓库 URL
func (g *GitService) GetRemoteURL(workspacePath string) (string, error) {
	output, err := g.runGitOutput(workspacePath, "remote", "get-url", "origin")
	if err != nil {
		return "", fmt.Errorf("获取远程仓库 URL 失败: %w", err)
	}
	return strings.TrimSpace(output), nil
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
// 如果配置了 GitPassword，会使用带认证的 URL 进行推送
func (g *GitService) CommitAndPush(workspacePath, message string) error {
	// 先 add 所有更改
	if err := g.runGit(workspacePath, "add", "-A"); err != nil {
		return fmt.Errorf("git add 失败: %w", err)
	}

	// 再 commit
	if err := g.runGit(workspacePath, "commit", "-m", message); err != nil {
		return fmt.Errorf("git commit 失败: %w", err)
	}

	// 推送到远程（使用带认证的 URL）
	pushURL, err := g.getAuthPushURL(workspacePath)
	if err != nil {
		return fmt.Errorf("获取推送 URL 失败: %w", err)
	}

	if pushURL != "" {
		// 使用带认证的 URL 推送
		if err := g.runGit(workspacePath, "push", pushURL, "HEAD"); err != nil {
			return fmt.Errorf("git push 失败: %w", err)
		}
	} else {
		// 使用默认方式推送
		if err := g.runGit(workspacePath, "push"); err != nil {
			return fmt.Errorf("git push 失败: %w", err)
		}
	}

	g.logger.Info(fmt.Sprintf("[GitService] 提交并推送已完成: message=%s, workspace=%s", message, workspacePath))
	return nil
}

// getAuthPushURL 获取带认证的推送 URL
// 格式: https://username:password@git.example.com/repo.git
func (g *GitService) getAuthPushURL(workspacePath string) (string, error) {
	// 如果没有配置密码，返回空字符串（使用默认方式）
	if g.config.GitPassword == "" {
		return "", nil
	}

	// 获取远程仓库 URL
	remoteURL, err := g.GetRemoteURL(workspacePath)
	if err != nil {
		// 没有远程仓库，返回空字符串
		return "", nil
	}

	// 在 URL 中插入认证信息
	// 格式: https://user:pass@host/path
	if strings.HasPrefix(remoteURL, "https://") {
		url := strings.TrimPrefix(remoteURL, "https://")
		return fmt.Sprintf("https://%s:%s@%s", g.config.GitUserName, g.config.GitPassword, url), nil
	}
	if strings.HasPrefix(remoteURL, "http://") {
		url := strings.TrimPrefix(remoteURL, "http://")
		return fmt.Sprintf("http://%s:%s@%s", g.config.GitUserName, g.config.GitPassword, url), nil
	}

	// 非 HTTP 协议，返回原 URL
	return remoteURL, nil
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
