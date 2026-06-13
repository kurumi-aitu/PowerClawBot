package service

import (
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

// GiteeGitService Gitee Git 操作服务实现
// 基于 Gitee API (gitee.com/api/v5) 的 IGitService 接口实现
type GiteeGitService struct {
	logger interfaces.ILogger
	config *config.Config
	client *http.Client
}

// NewGiteeGitService 创建 Gitee Git 服务实例
func NewGiteeGitService(logger interfaces.ILogger, cfg *config.Config) *GiteeGitService {
	return &GiteeGitService{
		logger: logger,
		config: cfg,
		client: &http.Client{Timeout: 30 * time.Second},
	}
}

// Gitee API 响应结构
type giteeRepoResponse struct {
	ID       int    `json:"id"`
	Name     string `json:"name"`
	FullName string `json:"full_name"`
	HTMLURL  string `json:"html_url"`
	SSHURL   string `json:"ssh_url"`
	HTTPURL  string `json:"http_url"`
}

// Gitee API 请求结构
type giteeCreateRepoRequest struct {
	Name            string `json:"name"`
	Description     string `json:"description"`
	Private         bool   `json:"private"`
	AutoInit        bool   `json:"auto_init"`
	Readme          string `json:"readme"`
	License         string `json:"license"`
	IsIssuesEnabled bool   `json:"is_issues_enabled"`
}

// Gitee 用户信息响应
type giteeUserResponse struct {
	ID    int    `json:"id"`
	Login string `json:"login"`
	Name  string `json:"name"`
	Type  string `json:"type"` // "User" 或 "Organization"
}

// ==================== 仓库管理 ====================

// InitWorkspace 初始化工作空间
// 1. 在 Gitee 创建远程仓库（如果不存在）
// 2. 克隆仓库到本地，或初始化本地仓库并关联远程
func (g *GiteeGitService) InitWorkspace(workspacePath, repoName string) error {
	// 获取 Gitee 所有者（用户名或组织）
	owner := g.getOwner()
	if owner == "" {
		return fmt.Errorf("未配置 Gitee 所有者，请设置 GIT_BASE_URL 环境变量")
	}

	// 检查远程仓库是否存在
	repoFullName := fmt.Sprintf("%s/%s", owner, repoName)
	exists, err := g.repoExists(repoFullName)
	if err != nil {
		g.logger.Warn(fmt.Sprintf("[GiteeGitService] 检查仓库失败: %v，将尝试创建", err))
	}

	if !exists {
		if err := g.createRepo(repoName); err != nil {
			return fmt.Errorf("创建远程仓库失败: %w", err)
		}
		g.logger.Info(fmt.Sprintf("[GiteeGitService] 远程仓库已创建: %s", repoFullName))
	}

	// 检查本地目录是否已经初始化
	if _, err := os.Stat(workspacePath + "/.git"); os.IsNotExist(err) {
		// 尝试克隆远程仓库
		remoteURL := g.buildRemoteURL(repoFullName)
		if err := g.cloneRepo(remoteURL, workspacePath); err != nil {
			// 克隆失败，初始化新的本地仓库
			g.logger.Info(fmt.Sprintf("[GiteeGitService] 克隆失败，初始化新仓库: %v", err))
			if err := g.initLocalRepo(workspacePath, repoFullName); err != nil {
				return err
			}
		}
	} else {
		// 已有本地仓库，确保远程配置正确
		g.ensureRemoteConfig(workspacePath, repoFullName)
	}

	// 配置用户信息
	g.configureGitUser(workspacePath)

	return nil
}

// DeleteWorkspace 删除本地工作空间目录
func (g *GiteeGitService) DeleteWorkspace(workspacePath string) error {
	// 安全检查：确保路径在 RootDir 内
	cfg := config.Get()
	cleanWorkspace := filepath.Clean(workspacePath)
	cleanRootDir := filepath.Clean(cfg.RootDir)
	if !strings.HasPrefix(cleanWorkspace, cleanRootDir+string(os.PathSeparator)) && cleanWorkspace != cleanRootDir {
		return fmt.Errorf("非法路径: 不允许删除工作空间外的目录")
	}

	if err := os.RemoveAll(workspacePath); err != nil {
		return fmt.Errorf("删除工作空间失败: %w", err)
	}
	g.logger.Info(fmt.Sprintf("[GiteeGitService] 工作空间已删除: path=%s", workspacePath))
	return nil
}

// DeleteRemoteRepo 删除远程仓库
func (g *GiteeGitService) DeleteRemoteRepo(repoFullName string) error {
	url := fmt.Sprintf("https://gitee.com/api/v5/repos/%s?access_token=%s", repoFullName, g.config.GitPassword)

	req, err := http.NewRequest("DELETE", url, nil)
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")

	resp, err := g.client.Do(req)
	if err != nil {
		return fmt.Errorf("删除仓库请求失败: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("删除仓库失败: status=%d, body=%s", resp.StatusCode, string(body))
	}

	g.logger.Info(fmt.Sprintf("[GiteeGitService] 远程仓库已删除: %s", repoFullName))
	return nil
}

// GetRemoteURL 获取远程仓库 URL
func (g *GiteeGitService) GetRemoteURL(workspacePath string) (string, error) {
	output, err := g.runGitOutput(workspacePath, "remote", "get-url", "origin")
	if err != nil {
		return "", fmt.Errorf("获取远程仓库 URL 失败: %w", err)
	}
	return strings.TrimSpace(output), nil
}

// ==================== 快照管理（Tag）====================

// CreateTag 创建 git tag（快照）
func (g *GiteeGitService) CreateTag(workspacePath, name, message string) error {
	args := []string{"tag", "-a", name}
	if message != "" {
		args = append(args, "-m", message)
	} else {
		args = append(args, "-m", fmt.Sprintf("快照: %s", name))
	}

	if err := g.runGit(workspacePath, args...); err != nil {
		return fmt.Errorf("创建 tag 失败: %w", err)
	}

	g.logger.Info(fmt.Sprintf("[GiteeGitService] 快照已创建: name=%s, workspace=%s", name, workspacePath))
	return nil
}

// ListTags 列出所有 git tag（快照列表）
func (g *GiteeGitService) ListTags(workspacePath string) ([]models.Snapshot, error) {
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
func (g *GiteeGitService) DeleteTag(workspacePath, name string) error {
	if err := g.runGit(workspacePath, "tag", "-d", name); err != nil {
		return fmt.Errorf("删除 tag 失败: %w", err)
	}

	g.logger.Info(fmt.Sprintf("[GiteeGitService] 快照已删除: name=%s, workspace=%s", name, workspacePath))
	return nil
}

// ==================== 提交管理 ====================

// CommitAll 提交所有更改（不推送）
func (g *GiteeGitService) CommitAll(workspacePath, message string) error {
	if err := g.runGit(workspacePath, "add", "-A"); err != nil {
		return fmt.Errorf("git add 失败: %w", err)
	}

	if err := g.runGit(workspacePath, "commit", "-m", message); err != nil {
		return fmt.Errorf("git commit 失败: %w", err)
	}

	g.logger.Info(fmt.Sprintf("[GiteeGitService] 提交已完成: message=%s, workspace=%s", message, workspacePath))
	return nil
}

// HasChanges 检查工作目录是否有未提交的更改
func (g *GiteeGitService) HasChanges(workspacePath string) (bool, error) {
	output, err := g.runGitOutput(workspacePath, "status", "--porcelain")
	if err != nil {
		return false, fmt.Errorf("检查变更状态失败: %w", err)
	}
	return strings.TrimSpace(output) != "", nil
}

// CommitAndPush 提交所有更改并推送到远程
func (g *GiteeGitService) CommitAndPush(workspacePath, message string) error {
	// 先 add 所有更改
	if err := g.runGit(workspacePath, "add", "-A"); err != nil {
		return fmt.Errorf("git add 失败: %w", err)
	}

	// 再 commit
	if err := g.runGit(workspacePath, "commit", "-m", message); err != nil {
		return fmt.Errorf("git commit 失败: %w", err)
	}

	// 检查是否有远程分支
	hasRemoteBranch := g.hasRemoteBranch(workspacePath)

	// 推送到远程（使用带认证的 URL）
	pushURL, err := g.getAuthPushURL(workspacePath)
	if err != nil {
		return fmt.Errorf("获取推送 URL 失败: %w", err)
	}

	if !hasRemoteBranch {
		// 没有远程分支，推送到 master 分支
		g.logger.Info("[GiteeGitService] 远程分支不存在，创建 master 分支并推送: workspace=" + workspacePath)
		if pushURL != "" {
			if err := g.runGit(workspacePath, "push", "-u", pushURL, "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := g.runGit(workspacePath, "push", "-u", "origin", "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	} else {
		// 有远程分支，直接推送
		if pushURL != "" {
			if err := g.runGit(workspacePath, "push", pushURL, "HEAD"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := g.runGit(workspacePath, "push"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	}

	g.logger.Info(fmt.Sprintf("[GiteeGitService] 提交并推送已完成: message=%s, workspace=%s", message, workspacePath))
	return nil
}

// hasRemoteBranch 检查是否有远程分支
func (g *GiteeGitService) hasRemoteBranch(workspacePath string) bool {
	branchName, err := g.runGitOutput(workspacePath, "rev-parse", "--abbrev-ref", "HEAD")
	if err != nil {
		return false
	}
	branchName = strings.TrimSpace(branchName)

	_, err = g.runGitOutput(workspacePath, "rev-parse", "--verify", "refs/remotes/origin/"+branchName)
	return err == nil
}

// Push 推送本地提交到远程
func (g *GiteeGitService) Push(workspacePath string) error {
	remoteURL, _ := g.GetRemoteURL(workspacePath)
	if remoteURL == "" {
		return fmt.Errorf("未配置远程仓库")
	}

	hasRemoteBranch := g.hasRemoteBranch(workspacePath)

	pushURL, err := g.getAuthPushURL(workspacePath)
	if err != nil {
		return fmt.Errorf("获取推送 URL 失败: %w", err)
	}

	if !hasRemoteBranch {
		// 没有远程分支，推送到 master 分支
		g.logger.Info("[GiteeGitService] 远程分支不存在，创建 master 分支并推送: workspace=" + workspacePath)
		if pushURL != "" {
			if err := g.runGit(workspacePath, "push", "-u", pushURL, "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := g.runGit(workspacePath, "push", "-u", "origin", "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	} else {
		// 有远程分支，直接推送
		if pushURL != "" {
			if err := g.runGit(workspacePath, "push", pushURL, "HEAD"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := g.runGit(workspacePath, "push"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	}

	g.logger.Info(fmt.Sprintf("[GiteeGitService] 推送完成: workspace=%s", workspacePath))
	return nil
}

// ==================== 历史记录 ====================

// GetHistory 获取提交历史
func (g *GiteeGitService) GetHistory(workspacePath string, limit int) ([]models.CommitHistory, error) {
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

	// 获取远程分支的最新 commit hash（使用当前分支的远程跟踪分支）
	remoteHead := ""
	branchName, _ := g.runGitOutput(workspacePath, "rev-parse", "--abbrev-ref", "HEAD")
	branchName = strings.TrimSpace(branchName)
	if branchName != "" {
		remoteRef := fmt.Sprintf("refs/remotes/origin/%s", branchName)
		remoteOutput, err := g.runGitOutput(workspacePath, "rev-parse", remoteRef)
		if err == nil {
			remoteHead = strings.TrimSpace(remoteOutput)
		}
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

		// 判断该提交是否已推送到远程
		isPushed := false
		if remoteHead != "" {
			isPushed = g.isCommitPushed(workspacePath, parts[0], remoteHead)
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

// isCommitPushed 判断提交是否已推送到远程
func (g *GiteeGitService) isCommitPushed(workspacePath, commitHash, remoteHead string) bool {
	if remoteHead == "" {
		return false
	}
	err := g.runGit(workspacePath, "merge-base", "--is-ancestor", commitHash, remoteHead)
	return err == nil
}

// ==================== 内部辅助方法 ====================

// getOwner 获取 Gitee 所有者（用户名或组织）
func (g *GiteeGitService) getOwner() string {
	// 从 GIT_BASE_URL 中提取所有者信息
	// 期望格式: https://gitee.com/{owner}
	if g.config.GitBaseURL != "" {
		parts := strings.Split(strings.TrimRight(g.config.GitBaseURL, "/"), "/")
		if len(parts) > 0 {
			return parts[len(parts)-1]
		}
	}
	return ""
}

// buildRemoteURL 构建远程仓库 URL
// Gitee 格式: https://gitee.com/{owner}/{repo}.git
func (g *GiteeGitService) buildRemoteURL(repoFullName string) string {
	return fmt.Sprintf("https://gitee.com/%s.git", repoFullName)
}

// getAuthPushURL 获取带认证的推送 URL
// Gitee 使用 token 认证: https://oauth2:{token}@gitee.com/{owner}/{repo}.git
func (g *GiteeGitService) getAuthPushURL(workspacePath string) (string, error) {
	if g.config.GitPassword == "" {
		return "", nil
	}

	remoteURL, err := g.GetRemoteURL(workspacePath)
	if err != nil {
		return "", nil
	}

	// 在 URL 中插入认证信息
	if strings.HasPrefix(remoteURL, "https://gitee.com/") {
		url := strings.TrimPrefix(remoteURL, "https://")
		return fmt.Sprintf("https://oauth2:%s@%s", g.config.GitPassword, url), nil
	}

	return remoteURL, nil
}

// repoExists 检查远程仓库是否存在
func (g *GiteeGitService) repoExists(repoFullName string) (bool, error) {
	url := fmt.Sprintf("https://gitee.com/api/v5/repos/%s?access_token=%s", repoFullName, g.config.GitPassword)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return false, err
	}

	req.Header.Set("Content-Type", "application/json")

	resp, err := g.client.Do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()

	return resp.StatusCode == http.StatusOK, nil
}

// createRepo 在 Gitee 创建仓库
func (g *GiteeGitService) createRepo(repoName string) error {
	owner := g.getOwner()

	// 判断是用户仓库还是组织仓库
	var url string
	if g.isUserOwner(owner) {
		url = fmt.Sprintf("https://gitee.com/api/v5/user/repos?access_token=%s", g.config.GitPassword)
	} else {
		url = fmt.Sprintf("https://gitee.com/api/v5/orgs/%s/repos?access_token=%s", owner, g.config.GitPassword)
	}

	reqBody := giteeCreateRepoRequest{
		Name:            repoName,
		Description:     fmt.Sprintf("由 Power Claw Bot 自动创建: %s", repoName),
		Private:         true,
		AutoInit:        true,
		Readme:          "default",
		IsIssuesEnabled: true,
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		return fmt.Errorf("序列化请求失败: %w", err)
	}

	req, err := http.NewRequest("POST", url, strings.NewReader(string(jsonData)))
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")

	resp, err := g.client.Do(req)
	if err != nil {
		return fmt.Errorf("创建仓库请求失败: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusCreated {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("创建仓库失败: status=%d, body=%s", resp.StatusCode, string(body))
	}

	return nil
}

// isUserOwner 判断是否为用户（而非组织）
func (g *GiteeGitService) isUserOwner(owner string) bool {
	url := fmt.Sprintf("https://gitee.com/api/v5/users/%s?access_token=%s", owner, g.config.GitPassword)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return true // 默认当作用户
	}

	req.Header.Set("Content-Type", "application/json")

	resp, err := g.client.Do(req)
	if err != nil {
		return true
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return true
	}

	// 读取响应，检查 type 字段
	body, _ := io.ReadAll(resp.Body)
	var user giteeUserResponse
	json.Unmarshal(body, &user)

	// Gitee 的用户类型：User 或 Organization
	return user.Type == "User" || user.Type == ""
}

// cloneRepo 克隆远程仓库
func (g *GiteeGitService) cloneRepo(remoteURL, workspacePath string) error {
	// 确保父目录存在
	parentDir := workspacePath[:strings.LastIndex(workspacePath, "/")]
	if err := os.MkdirAll(parentDir, 0755); err != nil {
		return fmt.Errorf("创建父目录失败: %w", err)
	}

	cmd := exec.Command("git", "clone", remoteURL, workspacePath)
	output, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("克隆失败: %s", string(output))
	}

	g.logger.Info(fmt.Sprintf("[GiteeGitService] 仓库已克隆: %s -> %s", remoteURL, workspacePath))
	return nil
}

// initLocalRepo 初始化本地仓库并关联远程
func (g *GiteeGitService) initLocalRepo(workspacePath, repoFullName string) error {
	if err := os.MkdirAll(workspacePath, 0755); err != nil {
		return fmt.Errorf("创建工作目录失败: %w", err)
	}

	if err := g.runGit(workspacePath, "init"); err != nil {
		return fmt.Errorf("git init 失败: %w", err)
	}

	remoteURL := g.buildRemoteURL(repoFullName)
	if err := g.runGit(workspacePath, "remote", "add", "origin", remoteURL); err != nil {
		return fmt.Errorf("添加远程仓库失败: %w", err)
	}

	g.logger.Info(fmt.Sprintf("[GiteeGitService] 本地仓库已初始化: path=%s, remote=%s", workspacePath, remoteURL))
	return nil
}

// ensureRemoteConfig 确保远程配置正确
func (g *GiteeGitService) ensureRemoteConfig(workspacePath, repoFullName string) {
	remoteURL := g.buildRemoteURL(repoFullName)
	g.runGit(workspacePath, "remote", "set-url", "origin", remoteURL)
}

// configureGitUser 配置 git 用户信息
func (g *GiteeGitService) configureGitUser(workspacePath string) {
	if g.config.GitUserName != "" {
		g.runGit(workspacePath, "config", "user.name", g.config.GitUserName)
	}
	if g.config.GitEmail != "" {
		g.runGit(workspacePath, "config", "user.email", g.config.GitEmail)
	}
}

// runGit 执行 git 命令（不关心输出）
func (g *GiteeGitService) runGit(workspacePath string, args ...string) error {
	cmd := exec.Command("git", args...)
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		g.logger.Error(fmt.Sprintf("[GiteeGitService] git 命令执行失败: git %s, output: %s, error: %v",
			strings.Join(args, " "), string(output), err))
		return fmt.Errorf("git %s 失败: %s", strings.Join(args, " "), strings.TrimSpace(string(output)))
	}
	return nil
}

// runGitOutput 执行 git 命令并返回输出
func (g *GiteeGitService) runGitOutput(workspacePath string, args ...string) (string, error) {
	cmd := exec.Command("git", args...)
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		g.logger.Error(fmt.Sprintf("[GiteeGitService] git 命令执行失败: git %s, output: %s, error: %v",
			strings.Join(args, " "), string(output), err))
		return "", fmt.Errorf("git %s 失败: %s", strings.Join(args, " "), strings.TrimSpace(string(output)))
	}
	return string(output), nil
}
