package service

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/common/interfaces"
	"strings"
	"time"
)

// GitHubGitService GitHub Git 操作服务实现
// 基于 GitHub API 的 IGitService 接口实现
type GitHubGitService struct {
	BaseGitService
	client *http.Client
}

// NewGitHubGitService 创建 GitHub Git 服务实例
func NewGitHubGitService(logger interfaces.ILogger, cfg *config.Config) *GitHubGitService {
	return &GitHubGitService{
		BaseGitService: BaseGitService{
			Logger:      logger,
			Config:      cfg,
			ServiceName: "GitHubGitService",
		},
		client: &http.Client{Timeout: 30 * time.Second},
	}
}

// ==================== 仓库管理 ====================

// InitWorkspace 初始化工作空间
func (g *GitHubGitService) InitWorkspace(workspacePath, repoName string) error {
	owner := g.getOwner()
	if owner == "" {
		return fmt.Errorf("未配置 GitHub 所有者信息，请设置 GIT_BASE_URL 环境变量")
	}

	repoFullName := fmt.Sprintf("%s/%s", owner, repoName)

	// 检查远程仓库是否存在
	exists, err := g.repoExists(repoFullName)
	if err != nil {
		g.Logger.Warn(fmt.Sprintf("[GitHubGitService] 检查仓库失败: %v，将尝试创建", err))
	}

	if !exists {
		if err := g.createRepo(owner, repoName); err != nil {
			return fmt.Errorf("创建远程仓库失败: %w", err)
		}
		g.Logger.Info(fmt.Sprintf("[GitHubGitService] 远程仓库已创建: %s", repoFullName))
	}

	// 检查本地目录是否已经初始化
	if _, err := os.Stat(workspacePath + "/.git"); os.IsNotExist(err) {
		remoteURL := g.BuildRemoteURL(repoFullName)
		if err := g.CloneRepo(remoteURL, workspacePath); err != nil {
			g.Logger.Info(fmt.Sprintf("[GitHubGitService] 克隆失败，初始化新仓库: %v", err))
			if err := g.InitLocalRepo(workspacePath, remoteURL); err != nil {
				return err
			}
		}
	} else {
		remoteURL := g.BuildRemoteURL(repoFullName)
		g.EnsureRemoteConfig(workspacePath, remoteURL)
	}

	g.ConfigureGitUser(workspacePath)
	return nil
}

// CommitAndPush 提交所有更改并推送到远程
func (g *GitHubGitService) CommitAndPush(workspacePath, message string) error {
	return g.CommitAndPushHelper(workspacePath, message, g.GetAuthPushURL)
}

// Push 推送本地提交到远程
func (g *GitHubGitService) Push(workspacePath string) error {
	return g.PushHelper(workspacePath, g.GetAuthPushURL)
}

// DeleteRemoteRepo 删除远程仓库
func (g *GitHubGitService) DeleteRemoteRepo(repoFullName string) error {
	url := fmt.Sprintf("https://api.github.com/repos/%s", repoFullName)

	req, err := http.NewRequest("DELETE", url, nil)
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+g.Config.GitPassword)
	req.Header.Set("Accept", "application/vnd.github.v3+json")

	resp, err := g.client.Do(req)
	if err != nil {
		return fmt.Errorf("删除仓库请求失败: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusNoContent {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("删除仓库失败: status=%d, body=%s", resp.StatusCode, string(body))
	}

	g.Logger.Info(fmt.Sprintf("[GitHubGitService] 远程仓库已删除: %s", repoFullName))
	return nil
}

// ==================== URL 构建 ====================

// getOwner 从配置中获取 GitHub 所有者
func (g *GitHubGitService) getOwner() string {
	if g.Config.GitBaseURL != "" {
		parts := strings.Split(strings.TrimRight(g.Config.GitBaseURL, "/"), "/")
		if len(parts) > 0 {
			return parts[len(parts)-1]
		}
	}
	return ""
}

// BuildRemoteURL 构建远程仓库 URL
func (g *GitHubGitService) BuildRemoteURL(repoFullName string) string {
	return fmt.Sprintf("https://github.com/%s.git", repoFullName)
}

// GetAuthPushURL 获取带认证的推送 URL
func (g *GitHubGitService) GetAuthPushURL(workspacePath string) (string, error) {
	if g.Config.GitPassword == "" {
		return "", nil
	}

	remoteURL, err := g.GetRemoteURL(workspacePath)
	if err != nil {
		return "", nil
	}

	if strings.HasPrefix(remoteURL, "https://") {
		url := strings.TrimPrefix(remoteURL, "https://")
		return fmt.Sprintf("https://x-access-token:%s@%s", g.Config.GitPassword, url), nil
	}

	return remoteURL, nil
}

// ==================== 远程仓库 API ====================

// repoExists 检查远程仓库是否存在
func (g *GitHubGitService) repoExists(repoFullName string) (bool, error) {
	url := fmt.Sprintf("https://api.github.com/repos/%s", repoFullName)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return false, err
	}

	req.Header.Set("Authorization", "Bearer "+g.Config.GitPassword)
	req.Header.Set("Accept", "application/vnd.github.v3+json")

	resp, err := g.client.Do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()

	return resp.StatusCode == http.StatusOK, nil
}

// createRepo 在 GitHub 平台创建仓库
func (g *GitHubGitService) createRepo(owner, repoName string) error {
	// 判断是用户还是组织
	isUser, _ := g.isUserOwner(owner)

	var url string
	if isUser {
		url = "https://api.github.com/user/repos"
	} else {
		url = fmt.Sprintf("https://api.github.com/orgs/%s/repos", owner)
	}

	reqBody := map[string]interface{}{
		"name":        repoName,
		"description": fmt.Sprintf("Power Claw Bot: %s", repoName),
		"private":     true,
		"auto_init":   false,
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		return fmt.Errorf("序列化请求失败: %w", err)
	}

	g.Logger.Info(fmt.Sprintf("[GitHubGitService] 创建远程仓库: url=%s", url))

	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonData))
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+g.Config.GitPassword)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/vnd.github.v3+json")

	resp, err := g.client.Do(req)
	if err != nil {
		return fmt.Errorf("创建仓库请求失败: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)

	if resp.StatusCode != http.StatusCreated && resp.StatusCode != http.StatusOK {
		g.Logger.Error(fmt.Sprintf("[GitHubGitService] 创建仓库失败: status=%d, body=%s", resp.StatusCode, string(body)))
		return fmt.Errorf("创建仓库失败: status=%d, body=%s", resp.StatusCode, string(body))
	}

	g.Logger.Info(fmt.Sprintf("[GitHubGitService] 远程仓库已创建: %s/%s", owner, repoName))
	return nil
}

// isUserOwner 判断是否为用户（而非组织）
func (g *GitHubGitService) isUserOwner(owner string) (bool, error) {
	url := fmt.Sprintf("https://api.github.com/users/%s", owner)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return false, err
	}

	req.Header.Set("Authorization", "Bearer "+g.Config.GitPassword)
	req.Header.Set("Accept", "application/vnd.github.v3+json")

	resp, err := g.client.Do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return false, fmt.Errorf("获取用户信息失败: status=%d", resp.StatusCode)
	}

	var result struct {
		Type string `json:"type"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return false, err
	}

	return result.Type == "User", nil
}
