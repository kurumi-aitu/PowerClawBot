package clients

import (
	"fmt"
	"os/exec"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/env"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// StdioMCPClient 标准输入输出 MCP 客户端
// 通过子进程的 stdin/stdout 进行通信
type StdioMCPClient struct {
	*sdkMCPClient
	envManager *env.EnvManager
}

// NewStdioMCPClient 创建标准输入输出 MCP 客户端
func NewStdioMCPClient(config interfaces.MCPClientConfig, envManager *env.EnvManager) (*StdioMCPClient, error) {
	if config.Command == "" {
		return nil, fmt.Errorf("command is required for stdio transport")
	}

	cmd := exec.Command(config.Command, config.Args...)

	// 设置环境变量
	if len(config.Env) > 0 {
		envVars := make([]string, 0, len(config.Env))
		for k, v := range config.Env {
			envVars = append(envVars, fmt.Sprintf("%s=%s", k, v))
		}
		cmd.Env = envVars
	}

	transport := &mcp.CommandTransport{Command: cmd}

	c := &StdioMCPClient{
		sdkMCPClient: newSDKMCPClient(config, transport),
		envManager:   envManager,
	}

	return c, nil
}

// Fork 用叠加后的环境变量创建新的 Stdio 客户端实例并连接
func (c *StdioMCPClient) Fork(envs map[string]string) (interfaces.IToolsLibrary, error) {
	newClient, err := NewStdioMCPClient(mergeEnvs(c.config, envs), c.envManager)
	if err != nil {
		return nil, err
	}
	if err := newClient.Connect(); err != nil {
		return nil, err
	}
	return newClient, nil
}

// Connect 连接（先检测依赖，再调用基类连接）
func (c *StdioMCPClient) Connect() error {
	if c.IsConnected() {
		return nil
	}

	// 检测环境依赖
	if err := c.checkDependency(); err != nil {
		return fmt.Errorf("check dependency failed: %w", err)
	}

	return c.sdkMCPClient.Connect()
}

// Disconnect 断开连接
func (c *StdioMCPClient) Disconnect() {
	c.sdkMCPClient.Disconnect()
}

// checkDependency 检测运行命令所需的环境依赖
func (c *StdioMCPClient) checkDependency() error {
	if c.envManager == nil {
		return nil
	}

	dependency := c.config.Dependency
	version := c.config.Version

	if dependency == "" {
		return nil
	}

	if dependency == "python" {
		// 检查 Python 环境
		installedVersions, err := c.envManager.ListInstalledPythonVersions()
		if err != nil {
			return err
		}

		isInstalled := false
		for _, v := range installedVersions {
			if v == version {
				isInstalled = true
				break
			}
		}

		if !isInstalled && version != "" {
			if _, err := c.envManager.InstallPython(version); err != nil {
				return err
			}
		}
	} else if dependency == "node" {
		// 检查 Node 环境
		installedVersions, err := c.envManager.ListInstalledNodeVersions()
		if err != nil {
			return err
		}

		isInstalled := false
		for _, v := range installedVersions {
			if v == version {
				isInstalled = true
				break
			}
		}

		if !isInstalled && version != "" {
			if _, err := c.envManager.InstallNode(version); err != nil {
				return err
			}
		}
	}

	return nil
}
