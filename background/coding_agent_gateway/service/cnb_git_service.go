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

// CnbGitService CNB Git 操作服务实现
// 基于 CNB (api.cnb.cool) 平台的 IGitService 接口实现
type CnbGitService struct {
	BaseGitService
	client *http.Client
}

// NewCnbGitService 创建 CNB Git 服务实例
func NewCnbGitService(logger interfaces.ILogger, cfg *config.Config) *CnbGitService {
	return &CnbGitService{
		BaseGitService: BaseGitService{
			Logger:      logger,
			Config:      cfg,
			ServiceName: "CnbGitService",
		},
		client: &http.Client{Timeout: 30 * time.Second},
	}
}

// ==================== 仓库管理 ====================

// InitWorkspace 初始化工作空间
func (c *CnbGitService) InitWorkspace(workspacePath, repoName string) error {
	orgSlug := c.getOrgSlug()
	if orgSlug == "" {
		return fmt.Errorf("未配置组织信息，请设置 GIT_BASE_URL 环境变量")
	}

	// 检查远程仓库是否存在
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

	// 检查本地目录是否已经初始化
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

// CommitAndPush 提交所有更改并推送到远程
func (c *CnbGitService) CommitAndPush(workspacePath, message string) error {
	return c.CommitAndPushHelper(workspacePath, message, c.GetAuthPushURL)
}

// Push 推送本地提交到远程
func (c *CnbGitService) Push(workspacePath string) error {
	return c.PushHelper(workspacePath, c.GetAuthPushURL)
}

// DeleteRemoteRepo 删除远程仓库
func (c *CnbGitService) DeleteRemoteRepo(repoPath string) error {
	parts := strings.Split(repoPath, "/")
	repoName := parts[len(parts)-1]

	apiBaseURL := c.getAPIBaseURL()
	url := fmt.Sprintf("%s/%s", strings.TrimRight(apiBaseURL, "/"), repoName)

	req, err := http.NewRequest("DELETE", url, nil)
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+c.Config.GitPassword)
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

	c.Logger.Info(fmt.Sprintf("[CnbGitService] 远程仓库已删除: %s", repoPath))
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

// getOrgSlug 从配置中获取组织 slug
func (c *CnbGitService) getOrgSlug() string {
	if c.Config.GitBaseURL != "" {
		parts := strings.Split(strings.TrimRight(c.Config.GitBaseURL, "/"), "/")
		if len(parts) > 0 {
			return parts[len(parts)-1]
		}
	}
	return ""
}

// BuildRemoteURL 构建远程仓库 URL
func (c *CnbGitService) BuildRemoteURL(repoName string) string {
	gitBaseURL := strings.TrimRight(c.Config.GitBaseURL, "/")
	return fmt.Sprintf("%s/%s.git", gitBaseURL, repoName)
}

// GetAuthPushURL 获取带认证的推送 URL
func (c *CnbGitService) GetAuthPushURL(workspacePath string) (string, error) {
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

// repoExists 检查远程仓库是否存在
func (c *CnbGitService) repoExists(repoPath string) (bool, error) {
	parts := strings.Split(repoPath, "/")
	repoName := parts[len(parts)-1]

	apiBaseURL := c.getAPIBaseURL()
	url := fmt.Sprintf("%s/%s", strings.TrimRight(apiBaseURL, "/"), repoName)

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return false, err
	}

	req.Header.Set("Authorization", "Bearer "+c.Config.GitPassword)
	req.Header.Set("Accept", "application/vnd.cnb.api+json")

	resp, err := c.client.Do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()

	return resp.StatusCode == http.StatusOK, nil
}

// createRepo 在 CNB 平台创建仓库
func (c *CnbGitService) createRepo(orgSlug, repoName string) error {
	apiBaseURL := c.getAPIBaseURL()
	url := fmt.Sprintf("%s/-/repos", strings.TrimRight(apiBaseURL, "/"))

	reqBody := map[string]interface{}{
		"name":        repoName,
		"description": fmt.Sprintf("Power Claw Bot: %s", repoName),
		"visibility":  "private",
		"initialize":  false,
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		return fmt.Errorf("序列化请求失败: %w", err)
	}

	c.Logger.Info(fmt.Sprintf("[CnbGitService] 创建远程仓库: url=%s, body=%s", url, string(jsonData)))

	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonData))
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+c.Config.GitPassword)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/vnd.cnb.api+json")

	resp, err := c.client.Do(req)
	if err != nil {
		return fmt.Errorf("创建仓库请求失败: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)

	if resp.StatusCode != http.StatusCreated && resp.StatusCode != http.StatusOK {
		c.Logger.Error(fmt.Sprintf("[CnbGitService] 创建仓库失败: status=%d, body=%s", resp.StatusCode, string(body)))
		return fmt.Errorf("创建仓库失败: status=%d, body=%s", resp.StatusCode, string(body))
	}

	c.Logger.Info(fmt.Sprintf("[CnbGitService] 远程仓库已创建: %s/%s", orgSlug, repoName))
	return nil
}
