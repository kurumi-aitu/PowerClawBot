package service

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/common/interfaces"
	"strings"
	"time"
)

// GiteeGitService Gitee Git 操作服务实现
type GiteeGitService struct {
	BaseGitService
}

// NewGiteeGitService 创建 Gitee Git 服务实例
func NewGiteeGitService(logger interfaces.ILogger, cfg *config.Config) *GiteeGitService {
	g := &GiteeGitService{}
	g.Logger = logger
	g.Config = cfg
	g.ServiceName = "GiteeGitService"
	g.Client = &http.Client{Timeout: 30 * time.Second}
	g.GetAuthPushURL = g.getAuthPushURL
	return g
}

// ==================== 仓库管理 ====================

// InitWorkspace 初始化工作空间
func (g *GiteeGitService) InitWorkspace(workspacePath, repoName string) error {
	owner := g.GetOwner()
	if owner == "" {
		return fmt.Errorf("未配置 Gitee 所有者信息，请设置 GIT_BASE_URL 环境变量")
	}

	repoFullName := fmt.Sprintf("%s/%s", owner, repoName)

	exists, err := g.repoExists(repoFullName)
	if err != nil {
		g.Logger.Warn(fmt.Sprintf("[GiteeGitService] 检查仓库失败: %v，将尝试创建", err))
	}

	if !exists {
		if err := g.createRepo(owner, repoName); err != nil {
			return fmt.Errorf("创建远程仓库失败: %w", err)
		}
		g.Logger.Info(fmt.Sprintf("[GiteeGitService] 远程仓库已创建: %s", repoFullName))
	}

	if _, err := os.Stat(workspacePath + "/.git"); os.IsNotExist(err) {
		remoteURL := g.BuildRemoteURL(repoFullName)
		if err := g.CloneRepo(remoteURL, workspacePath); err != nil {
			g.Logger.Info(fmt.Sprintf("[GiteeGitService] 克隆失败，初始化新仓库: %v", err))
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

// ==================== URL 构建 ====================

// BuildRemoteURL 构建远程仓库 URL
func (g *GiteeGitService) BuildRemoteURL(repoFullName string) string {
	return fmt.Sprintf("https://gitee.com/%s.git", repoFullName)
}

// getAuthPushURL 获取带认证的推送 URL
func (g *GiteeGitService) getAuthPushURL(workspacePath string) (string, error) {
	if g.Config.GitPassword == "" {
		return "", nil
	}
	remoteURL, err := g.GetRemoteURL(workspacePath)
	if err != nil {
		return "", nil
	}
	if strings.HasPrefix(remoteURL, "https://") {
		url := strings.TrimPrefix(remoteURL, "https://")
		return fmt.Sprintf("https://oauth2:%s@%s", g.Config.GitPassword, url), nil
	}
	return remoteURL, nil
}

// ==================== 远程仓库 API ====================

func (g *GiteeGitService) authHeaders() map[string]string {
	return map[string]string{
		"Authorization": "Bearer " + g.Config.GitPassword,
	}
}

// repoExists 检查远程仓库是否存在
func (g *GiteeGitService) repoExists(repoFullName string) (bool, error) {
	url := fmt.Sprintf("https://gitee.com/api/v5/repos/%s", repoFullName)
	status, _, err := g.apiGet(url, g.authHeaders())
	if err != nil {
		return false, err
	}
	return status == http.StatusOK, nil
}

// createRepo 在 Gitee 平台创建仓库
func (g *GiteeGitService) createRepo(owner, repoName string) error {
	isUser, _ := g.isUserOwner(owner)

	var url string
	if isUser {
		url = "https://gitee.com/api/v5/user/repos"
	} else {
		url = fmt.Sprintf("https://gitee.com/api/v5/orgs/%s/repos", owner)
	}

	payload := map[string]interface{}{
		"name":        repoName,
		"description": fmt.Sprintf("Power Claw Bot: %s", repoName),
		"private":     true,
		"auto_init":   false,
	}

	g.Logger.Info(fmt.Sprintf("[GiteeGitService] 创建远程仓库: url=%s", url))

	status, body, err := g.apiPostJSON(url, payload, g.authHeaders())
	if err != nil {
		return fmt.Errorf("创建仓库请求失败: %w", err)
	}
	if status != http.StatusCreated && status != http.StatusOK {
		g.Logger.Error(fmt.Sprintf("[GiteeGitService] 创建仓库失败: status=%d, body=%s", status, string(body)))
		return fmt.Errorf("创建仓库失败: status=%d, body=%s", status, string(body))
	}

	g.Logger.Info(fmt.Sprintf("[GiteeGitService] 远程仓库已创建: %s/%s", owner, repoName))
	return nil
}

// isUserOwner 判断是否为用户（而非组织）
func (g *GiteeGitService) isUserOwner(owner string) (bool, error) {
	url := fmt.Sprintf("https://gitee.com/api/v5/users/%s", owner)
	status, body, err := g.apiGet(url, g.authHeaders())
	if err != nil {
		return false, err
	}
	if status != http.StatusOK {
		return false, fmt.Errorf("获取用户信息失败: status=%d", status)
	}
	var result struct {
		Type string `json:"type"`
	}
	if err := json.Unmarshal(body, &result); err != nil {
		return false, err
	}
	return result.Type == "User" || result.Type == "", nil
}
