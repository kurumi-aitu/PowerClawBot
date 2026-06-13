package service

import (
	"bytes"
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

// CnbGitService CNB Git 操作服务实现
// 基于 CNB (api.cnb.cool) 平台的 IGitService 接口实现
type CnbGitService struct {
	logger interfaces.ILogger
	config *config.Config
	client *http.Client
}

// NewCnbGitService 创建 CNB Git 服务实例
func NewCnbGitService(logger interfaces.ILogger, cfg *config.Config) *CnbGitService {
	return &CnbGitService{
		logger: logger,
		config: cfg,
		client: &http.Client{Timeout: 30 * time.Second},
	}
}

// ==================== 仓库管理 ====================

// InitWorkspace 初始化工作空间
// 1. 在 CNB 平台创建远程仓库（如果不存在）
// 2. 克隆仓库到本地，或初始化本地仓库并关联远程
func (c *CnbGitService) InitWorkspace(workspacePath, repoName string) error {
	// 获取组织 slug（从 GitBaseURL 中提取）
	orgSlug := c.getOrgSlug()
	if orgSlug == "" {
		return fmt.Errorf("未配置组织信息，请设置 GIT_BASE_URL 环境变量")
	}

	// 检查远程仓库是否存在，不存在则创建
	repoPath := fmt.Sprintf("%s/%s", orgSlug, repoName)
	exists, err := c.repoExists(repoPath)
	if err != nil {
		c.logger.Warn(fmt.Sprintf("[CnbGitService] 检查仓库失败: %v，将尝试创建", err))
	}

	if !exists {
		if err := c.createRepo(orgSlug, repoName); err != nil {
			return fmt.Errorf("创建远程仓库失败: %w", err)
		}
		c.logger.Info(fmt.Sprintf("[CnbGitService] 远程仓库已创建: %s", repoPath))
	}

	// 检查本地目录是否已经初始化
	if _, err := os.Stat(workspacePath + "/.git"); os.IsNotExist(err) {
		// 尝试克隆远程仓库（使用 repoName 构建 URL）
		remoteURL := c.buildRemoteURL(repoName)
		if err := c.cloneRepo(remoteURL, workspacePath); err != nil {
			// 克隆失败，初始化新的本地仓库
			c.logger.Info(fmt.Sprintf("[CnbGitService] 克隆失败，初始化新仓库: %v", err))
			if err := c.initLocalRepo(workspacePath, repoName); err != nil {
				return err
			}
		}
	} else {
		// 已有本地仓库，确保远程配置正确
		c.ensureRemoteConfig(workspacePath, repoName)
	}

	// 配置用户信息
	c.configureGitUser(workspacePath)

	return nil
}

// DeleteWorkspace 删除本地工作空间目录
func (c *CnbGitService) DeleteWorkspace(workspacePath string) error {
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
	c.logger.Info(fmt.Sprintf("[CnbGitService] 工作空间已删除: path=%s", workspacePath))
	return nil
}

// DeleteRemoteRepo 删除远程仓库
// CNB API: DELETE https://api.cnb.cool/{orgSlug}/{repoName}
func (c *CnbGitService) DeleteRemoteRepo(repoPath string) error {
	// 从 repoPath 中提取 repoName
	parts := strings.Split(repoPath, "/")
	repoName := parts[len(parts)-1]

	// 使用 API 地址（api.cnb.cool）
	apiBaseURL := c.getAPIBaseURL()
	url := fmt.Sprintf("%s/%s", strings.TrimRight(apiBaseURL, "/"), repoName)

	req, err := http.NewRequest("DELETE", url, nil)
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+c.config.GitPassword)
	req.Header.Set("Accept", "application/vnd.cnb.api+json")

	resp, err := c.client.Do(req)
	if err != nil {
		return fmt.Errorf("删除仓库请求失败: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusNoContent {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("删除仓库失败: status=%d, body=%s", resp.StatusCode, string(body))
	}

	c.logger.Info(fmt.Sprintf("[CnbGitService] 远程仓库已删除: %s", repoPath))
	return nil
}

// GetRemoteURL 获取远程仓库 URL
func (c *CnbGitService) GetRemoteURL(workspacePath string) (string, error) {
	output, err := c.runGitOutput(workspacePath, "remote", "get-url", "origin")
	if err != nil {
		return "", fmt.Errorf("获取远程仓库 URL 失败: %w", err)
	}
	return strings.TrimSpace(output), nil
}

// ==================== 快照管理（Tag）====================

// CreateTag 创建 git tag（快照）
func (c *CnbGitService) CreateTag(workspacePath, name, message string) error {
	args := []string{"tag", "-a", name}
	if message != "" {
		args = append(args, "-m", message)
	} else {
		args = append(args, "-m", fmt.Sprintf("快照: %s", name))
	}

	if err := c.runGit(workspacePath, args...); err != nil {
		return fmt.Errorf("创建 tag 失败: %w", err)
	}

	c.logger.Info(fmt.Sprintf("[CnbGitService] 快照已创建: name=%s, workspace=%s", name, workspacePath))
	return nil
}

// ListTags 列出所有 git tag（快照列表）
func (c *CnbGitService) ListTags(workspacePath string) ([]models.Snapshot, error) {
	output, err := c.runGitOutput(workspacePath,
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
func (c *CnbGitService) DeleteTag(workspacePath, name string) error {
	if err := c.runGit(workspacePath, "tag", "-d", name); err != nil {
		return fmt.Errorf("删除 tag 失败: %w", err)
	}

	c.logger.Info(fmt.Sprintf("[CnbGitService] 快照已删除: name=%s, workspace=%s", name, workspacePath))
	return nil
}

// ==================== 提交管理 ====================

// CommitAll 提交所有更改（不推送）
func (c *CnbGitService) CommitAll(workspacePath, message string) error {
	if err := c.runGit(workspacePath, "add", "-A"); err != nil {
		return fmt.Errorf("git add 失败: %w", err)
	}

	if err := c.runGit(workspacePath, "commit", "-m", message); err != nil {
		return fmt.Errorf("git commit 失败: %w", err)
	}

	c.logger.Info(fmt.Sprintf("[CnbGitService] 提交已完成: message=%s, workspace=%s", message, workspacePath))
	return nil
}

// HasChanges 检查工作目录是否有未提交的更改
func (c *CnbGitService) HasChanges(workspacePath string) (bool, error) {
	output, err := c.runGitOutput(workspacePath, "status", "--porcelain")
	if err != nil {
		return false, fmt.Errorf("检查变更状态失败: %w", err)
	}
	return strings.TrimSpace(output) != "", nil
}

// CommitAndPush 提交所有更改并推送到远程
func (c *CnbGitService) CommitAndPush(workspacePath, message string) error {
	// 先 add 所有更改
	if err := c.runGit(workspacePath, "add", "-A"); err != nil {
		return fmt.Errorf("git add 失败: %w", err)
	}

	// 再 commit
	if err := c.runGit(workspacePath, "commit", "-m", message); err != nil {
		return fmt.Errorf("git commit 失败: %w", err)
	}

	// 检查是否有远程分支
	hasRemoteBranch := c.hasRemoteBranch(workspacePath)

	// 推送到远程（使用带认证的 URL）
	pushURL, err := c.getAuthPushURL(workspacePath)
	if err != nil {
		return fmt.Errorf("获取推送 URL 失败: %w", err)
	}

	if !hasRemoteBranch {
		// 没有远程分支，推送到 master 分支
		c.logger.Info("[CnbGitService] 远程分支不存在，创建 master 分支并推送: workspace=" + workspacePath)
		if pushURL != "" {
			if err := c.runGit(workspacePath, "push", "-u", pushURL, "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := c.runGit(workspacePath, "push", "-u", "origin", "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	} else {
		// 有远程分支，直接推送
		if pushURL != "" {
			if err := c.runGit(workspacePath, "push", pushURL, "HEAD"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := c.runGit(workspacePath, "push"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	}

	c.logger.Info(fmt.Sprintf("[CnbGitService] 提交并推送已完成: message=%s, workspace=%s", message, workspacePath))
	return nil
}

// hasRemoteBranch 检查是否有远程分支
func (c *CnbGitService) hasRemoteBranch(workspacePath string) bool {
	// 获取当前分支名
	branchName, err := c.runGitOutput(workspacePath, "rev-parse", "--abbrev-ref", "HEAD")
	if err != nil {
		return false
	}
	branchName = strings.TrimSpace(branchName)

	// 检查远程是否有该分支
	_, err = c.runGitOutput(workspacePath, "rev-parse", "--verify", "refs/remotes/origin/"+branchName)
	return err == nil
}

// Push 推送本地提交到远程
func (c *CnbGitService) Push(workspacePath string) error {
	// 检查是否有远程仓库
	remoteURL, _ := c.GetRemoteURL(workspacePath)
	if remoteURL == "" {
		return fmt.Errorf("未配置远程仓库")
	}

	// 检查是否有远程分支
	hasRemoteBranch := c.hasRemoteBranch(workspacePath)

	// 获取带认证的推送 URL
	pushURL, err := c.getAuthPushURL(workspacePath)
	if err != nil {
		return fmt.Errorf("获取推送 URL 失败: %w", err)
	}

	if !hasRemoteBranch {
		// 没有远程分支，推送到 master 分支
		c.logger.Info("[CnbGitService] 远程分支不存在，创建 master 分支并推送: workspace=" + workspacePath)
		if pushURL != "" {
			if err := c.runGit(workspacePath, "push", "-u", pushURL, "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := c.runGit(workspacePath, "push", "-u", "origin", "HEAD:refs/heads/master"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	} else {
		// 有远程分支，直接推送
		if pushURL != "" {
			if err := c.runGit(workspacePath, "push", pushURL, "HEAD"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		} else {
			if err := c.runGit(workspacePath, "push"); err != nil {
				return fmt.Errorf("git push 失败: %w", err)
			}
		}
	}

	c.logger.Info(fmt.Sprintf("[CnbGitService] 推送完成: workspace=%s", workspacePath))
	return nil
}

// ==================== 历史记录 ====================

// GetHistory 获取提交历史
func (c *CnbGitService) GetHistory(workspacePath string, limit int) ([]models.CommitHistory, error) {
	if limit <= 0 {
		limit = 50
	}

	output, err := c.runGitOutput(workspacePath,
		"log",
		"--format=%H|%h|%ai|%an|%s",
		fmt.Sprintf("-n %d", limit),
	)
	if err != nil {
		return nil, fmt.Errorf("获取提交历史失败: %w", err)
	}

	// 获取远程分支的最新 commit hash（使用当前分支的远程跟踪分支）
	remoteHead := ""
	branchName, _ := c.runGitOutput(workspacePath, "rev-parse", "--abbrev-ref", "HEAD")
	branchName = strings.TrimSpace(branchName)
	if branchName != "" {
		remoteRef := fmt.Sprintf("refs/remotes/origin/%s", branchName)
		remoteOutput, err := c.runGitOutput(workspacePath, "rev-parse", remoteRef)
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
			isPushed = c.isCommitPushed(workspacePath, parts[0], remoteHead)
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
// 通过检查该提交是否是远程分支的祖先
func (c *CnbGitService) isCommitPushed(workspacePath, commitHash, remoteHead string) bool {
	// 如果远程 HEAD 为空，说明没有远程分支
	if remoteHead == "" {
		return false
	}

	// 检查该提交是否是远程 HEAD 的祖先
	// git merge-base --is-ancestor commitHash remoteHead
	err := c.runGit(workspacePath, "merge-base", "--is-ancestor", commitHash, remoteHead)
	return err == nil
}

// ==================== 内部辅助方法 ====================

// getOrgSlug 从配置中获取组织 slug
func (c *CnbGitService) getOrgSlug() string {
	// 从 GIT_BASE_URL 中提取组织信息，或使用单独的环境变量
	// 期望格式: https://api.cnb.cool/{orgSlug}
	if c.config.GitBaseURL != "" {
		parts := strings.Split(strings.TrimRight(c.config.GitBaseURL, "/"), "/")
		if len(parts) > 0 {
			return parts[len(parts)-1]
		}
	}
	return ""
}

// buildRemoteURL 构建远程仓库 URL
// CNB 格式: https://cnb.cool/{orgPath}/{repoName}.git
// repoName: 仓库名称（不含组织路径）
func (c *CnbGitService) buildRemoteURL(repoName string) string {
	// GIT_BASE_URL 已经包含完整的组织路径，直接拼接仓库名
	gitBaseURL := strings.TrimRight(c.config.GitBaseURL, "/")
	return fmt.Sprintf("%s/%s.git", gitBaseURL, repoName)
}

// getAuthPushURL 获取带认证的推送 URL
func (c *CnbGitService) getAuthPushURL(workspacePath string) (string, error) {
	if c.config.GitPassword == "" {
		return "", nil
	}

	remoteURL, err := c.GetRemoteURL(workspacePath)
	if err != nil {
		return "", nil
	}

	// 在 URL 中插入认证信息: https://token:{password}@cnb.cool/...
	if strings.HasPrefix(remoteURL, "https://") {
		url := strings.TrimPrefix(remoteURL, "https://")
		return fmt.Sprintf("https://token:%s@%s", c.config.GitPassword, url), nil
	}
	if strings.HasPrefix(remoteURL, "http://") {
		url := strings.TrimPrefix(remoteURL, "http://")
		return fmt.Sprintf("http://token:%s@%s", c.config.GitPassword, url), nil
	}

	return remoteURL, nil
}

// repoExists 检查远程仓库是否存在
// CNB API: GET https://api.cnb.cool/{orgSlug}/{repoName}
func (c *CnbGitService) repoExists(repoPath string) (bool, error) {
	// 从 repoPath 中提取 repoName
	parts := strings.Split(repoPath, "/")
	repoName := parts[len(parts)-1]

	// 使用 API 地址（api.cnb.cool）
	apiBaseURL := c.getAPIBaseURL()
	url := fmt.Sprintf("%s/%s", strings.TrimRight(apiBaseURL, "/"), repoName)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return false, err
	}

	req.Header.Set("Authorization", "Bearer "+c.config.GitPassword)
	req.Header.Set("Accept", "application/vnd.cnb.api+json")

	resp, err := c.client.Do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()

	return resp.StatusCode == http.StatusOK, nil
}

// getAPIBaseURL 获取 CNB API 基础地址
// 优先使用 GIT_API_URL，如果没有则从 GIT_BASE_URL 转换
func (c *CnbGitService) getAPIBaseURL() string {
	if c.config.GitAPIURL != "" {
		return c.config.GitAPIURL
	}
	// 兜底：将 cnb.cool 转换为 api.cnb.cool
	return strings.Replace(c.config.GitBaseURL, "cnb.cool", "api.cnb.cool", 1)
}

// createRepo 在 CNB 平台创建仓库
// CNB API: POST https://api.cnb.cool/{orgSlug}/-/repos
func (c *CnbGitService) createRepo(orgSlug, repoName string) error {
	// 使用 API 地址（api.cnb.cool）
	apiBaseURL := c.getAPIBaseURL()
	url := fmt.Sprintf("%s/-/repos", strings.TrimRight(apiBaseURL, "/"))

	// CNB API 要求的参数格式
	reqBody := map[string]interface{}{
		"name":        repoName,
		"description": fmt.Sprintf("Power Claw Bot: %s", repoName),
		"visibility":  "private",
		"initialize":  false, // 不自动初始化，由本地推送
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		return fmt.Errorf("序列化请求失败: %w", err)
	}

	c.logger.Info(fmt.Sprintf("[CnbGitService] 创建远程仓库: url=%s, body=%s", url, string(jsonData)))

	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonData))
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+c.config.GitPassword)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/vnd.cnb.api+json")

	resp, err := c.client.Do(req)
	if err != nil {
		return fmt.Errorf("创建仓库请求失败: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)

	if resp.StatusCode != http.StatusCreated && resp.StatusCode != http.StatusOK {
		c.logger.Error(fmt.Sprintf("[CnbGitService] 创建仓库失败: status=%d, body=%s", resp.StatusCode, string(body)))
		return fmt.Errorf("创建仓库失败: status=%d, body=%s", resp.StatusCode, string(body))
	}

	c.logger.Info(fmt.Sprintf("[CnbGitService] 远程仓库已创建: %s/%s", orgSlug, repoName))
	return nil
}

// cloneRepo 克隆远程仓库
func (c *CnbGitService) cloneRepo(remoteURL, workspacePath string) error {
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

	c.logger.Info(fmt.Sprintf("[CnbGitService] 仓库已克隆: %s -> %s", remoteURL, workspacePath))
	return nil
}

// initLocalRepo 初始化本地仓库并关联远程
// repoName: 仓库名称（不含组织路径）
func (c *CnbGitService) initLocalRepo(workspacePath, repoName string) error {
	if err := os.MkdirAll(workspacePath, 0755); err != nil {
		return fmt.Errorf("创建工作目录失败: %w", err)
	}

	if err := c.runGit(workspacePath, "init"); err != nil {
		return fmt.Errorf("git init 失败: %w", err)
	}

	remoteURL := c.buildRemoteURL(repoName)
	if err := c.runGit(workspacePath, "remote", "add", "origin", remoteURL); err != nil {
		return fmt.Errorf("添加远程仓库失败: %w", err)
	}

	c.logger.Info(fmt.Sprintf("[CnbGitService] 本地仓库已初始化: path=%s, remote=%s", workspacePath, remoteURL))
	return nil
}

// ensureRemoteConfig 确保远程配置正确
// repoName: 仓库名称（不含组织路径）
func (c *CnbGitService) ensureRemoteConfig(workspacePath, repoName string) {
	remoteURL := c.buildRemoteURL(repoName)
	// 更新远程 URL（如果需要）
	c.runGit(workspacePath, "remote", "set-url", "origin", remoteURL)
}

// configureGitUser 配置 git 用户信息
func (c *CnbGitService) configureGitUser(workspacePath string) {
	if c.config.GitUserName != "" {
		c.runGit(workspacePath, "config", "user.name", c.config.GitUserName)
	}
	if c.config.GitEmail != "" {
		c.runGit(workspacePath, "config", "user.email", c.config.GitEmail)
	}
}

// runGit 执行 git 命令（不关心输出）
func (c *CnbGitService) runGit(workspacePath string, args ...string) error {
	cmd := exec.Command("git", args...)
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		c.logger.Error(fmt.Sprintf("[CnbGitService] git 命令执行失败: git %s, output: %s, error: %v",
			strings.Join(args, " "), string(output), err))
		return fmt.Errorf("git %s 失败: %s", strings.Join(args, " "), strings.TrimSpace(string(output)))
	}
	return nil
}

// runGitOutput 执行 git 命令并返回输出
func (c *CnbGitService) runGitOutput(workspacePath string, args ...string) (string, error) {
	cmd := exec.Command("git", args...)
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		c.logger.Error(fmt.Sprintf("[CnbGitService] git 命令执行失败: git %s, output: %s, error: %v",
			strings.Join(args, " "), string(output), err))
		return "", fmt.Errorf("git %s 失败: %s", strings.Join(args, " "), strings.TrimSpace(string(output)))
	}
	return string(output), nil
}
