package service

import (
	"fmt"
	"net/http"
	"os"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/common/interfaces"
	"strings"
	"time"
)

// CnbGitService CNB Git 操作服务实现
type CnbGitService struct {
	BaseGitService
}

// NewCnbGitService 创建 CNB Git 服务实例
func NewCnbGitService(logger interfaces.ILogger, cfg *config.Config) *CnbGitService {
	c := &CnbGitService{}
	c.Logger = logger
	c.Config = cfg
	c.ServiceName = "CnbGitService"
	c.Client = &http.Client{Timeout: 30 * time.Second}
	c.GetAuthPushURL = c.getAuthPushURL
	return c
}

// ==================== 仓库管理 ====================

// InitWorkspace 初始化工作空间
func (c *CnbGitService) InitWorkspace(workspacePath, repoName string) error {
	orgSlug := c.GetOwner()
	if orgSlug == "" {
		return fmt.Errorf("未配置组织信息，请设置 GIT_BASE_URL 环境变量")
	}

	repoPath := fmt.Sprintf("%s/%s", orgSlug, repoName)
	exists, err := c.repoExists(repoPath)
	if err != nil {
		c.Logger.Warn(fmt.Sprintf("[CnbGitService] 检查仓库失败: %v，将尝试创建", err))
	}

	if !exists {
		if err := c.createRepo(orgSlug, repoName); err != nil {
			return fmt.Errorf("创建远程仓库失败: %w", err)
		}
		c.Logger.Info(fmt.Sprintf("[CnbGitService] 远程仓库已创建: %s", repoPath))
	}

	if _, err := os.Stat(workspacePath + "/.git"); os.IsNotExist(err) {
		remoteURL := c.BuildRemoteURL(repoName)
		if err := c.CloneRepo(remoteURL, workspacePath); err != nil {
			c.Logger.Info(fmt.Sprintf("[CnbGitService] 克隆失败，初始化新仓库: %v", err))
			if err := c.InitLocalRepo(workspacePath, remoteURL); err != nil {
				return err
			}
		}
	} else {
		remoteURL := c.BuildRemoteURL(repoName)
		c.EnsureRemoteConfig(workspacePath, remoteURL)
	}

	c.ConfigureGitUser(workspacePath)
	return nil
}

// ==================== URL 构建 ====================

// getAPIBaseURL 获取 CNB API 基础地址
func (c *CnbGitService) getAPIBaseURL() string {
	if c.Config.GitAPIURL != "" {
		return c.Config.GitAPIURL
	}
	return strings.Replace(c.Config.GitBaseURL, "cnb.cool", "api.cnb.cool", 1)
}

// BuildRemoteURL 构建远程仓库 URL
func (c *CnbGitService) BuildRemoteURL(repoName string) string {
	gitBaseURL := strings.TrimRight(c.Config.GitBaseURL, "/")
	return fmt.Sprintf("%s/%s.git", gitBaseURL, repoName)
}

// getAuthPushURL 获取带认证的推送 URL
func (c *CnbGitService) getAuthPushURL(workspacePath string) (string, error) {
	if c.Config.GitPassword == "" {
		return "", nil
	}
	remoteURL, err := c.GetRemoteURL(workspacePath)
	if err != nil {
		return "", nil
	}
	if strings.HasPrefix(remoteURL, "https://") {
		url := strings.TrimPrefix(remoteURL, "https://")
		return fmt.Sprintf("https://token:%s@%s", c.Config.GitPassword, url), nil
	}
	if strings.HasPrefix(remoteURL, "http://") {
		url := strings.TrimPrefix(remoteURL, "http://")
		return fmt.Sprintf("http://token:%s@%s", c.Config.GitPassword, url), nil
	}
	return remoteURL, nil
}

// ==================== 远程仓库 API ====================

func (c *CnbGitService) authHeaders() map[string]string {
	return map[string]string{
		"Authorization": "Bearer " + c.Config.GitPassword,
		"Accept":        "application/vnd.cnb.api+json",
	}
}

// repoExists 检查远程仓库是否存在
func (c *CnbGitService) repoExists(repoPath string) (bool, error) {
	parts := strings.Split(repoPath, "/")
	repoName := parts[len(parts)-1]
	apiBaseURL := c.getAPIBaseURL()
	url := fmt.Sprintf("%s/%s", strings.TrimRight(apiBaseURL, "/"), repoName)

	status, _, err := c.apiGet(url, c.authHeaders())
	if err != nil {
		return false, err
	}
	return status == http.StatusOK, nil
}

// createRepo 在 CNB 平台创建仓库
func (c *CnbGitService) createRepo(orgSlug, repoName string) error {
	apiBaseURL := c.getAPIBaseURL()
	url := fmt.Sprintf("%s/-/repos", strings.TrimRight(apiBaseURL, "/"))

	payload := map[string]interface{}{
		"name":        repoName,
		"description": fmt.Sprintf("Power Claw Bot: %s", repoName),
		"visibility":  "private",
		"initialize":  false,
	}

	c.Logger.Info(fmt.Sprintf("[CnbGitService] 创建远程仓库: url=%s", url))

	status, body, err := c.apiPostJSON(url, payload, c.authHeaders())
	if err != nil {
		return fmt.Errorf("创建仓库请求失败: %w", err)
	}
	if status != http.StatusCreated && status != http.StatusOK {
		c.Logger.Error(fmt.Sprintf("[CnbGitService] 创建仓库失败: status=%d, body=%s", status, string(body)))
		return fmt.Errorf("创建仓库失败: status=%d, body=%s", status, string(body))
	}

	c.Logger.Info(fmt.Sprintf("[CnbGitService] 远程仓库已创建: %s/%s", orgSlug, repoName))
	return nil
}
