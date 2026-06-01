package env

import (
	"fmt"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	nodemanager "power-claw-bot/node-manager"
	pythonmanager "power-claw-bot/python-manager"
	"sync"
)

// EnvManager 环境管理器，实现 IProcessEnvManager 接口
type EnvManager struct {
	config    interfaces.IPowerClawConfig
	logger    interfaces.ILogger
	pythonMgr *pythonmanager.PythonVersionManager
	nodeMgr   *nodemanager.NodeManager

	defaultPythonVersion *pythonmanager.InstalledPython
	defaultNodeVersion   *nodemanager.NodeVersion

	isInitialized bool
	initMu        sync.Mutex
	process       *EnvProcess
}

// NewEnvManager 创建环境管理器，从 ore 容器获取依赖
func NewEnvManager() *EnvManager {
	return &EnvManager{
		process: &EnvProcess{},
	}
}

// Init 初始化环境管理器
func (m *EnvManager) Init() error {
	if m.isInitialized {
		return nil
	}
	m.initMu.Lock()
	defer m.initMu.Unlock()

	// 双重检查
	if m.isInitialized {
		return nil
	}

	// 从 serverids 获取依赖
	m.config = serverids.GetPowerClawConfig()
	m.logger = serverids.GetLogger()

	rootDir := m.config.GetRootDir()
	envDir := filepath.Join(rootDir, "envs")

	// 初始化 Python 版本管理器
	pythonDir := filepath.Join(envDir, "python")
	m.pythonMgr = pythonmanager.NewPythonVersionManager(
		pythonDir,
		"https://gitee.com/haogooder/uv/releases/download",
		"https://pypi.tuna.tsinghua.edu.cn/simple",
		"https://mirrors.ustc.edu.cn/github-release/astral-sh/python-build-standalone/",
	)
	if err := m.pythonMgr.Init(); err != nil {
		return fmt.Errorf("初始化 Python 版本管理器失败: %w", err)
	}

	defaultPython, err := m.pythonMgr.InstallLatestLTS()
	if err != nil {
		return fmt.Errorf("安装默认 Python 版本失败: %w", err)
	}
	m.defaultPythonVersion = defaultPython
	m.logger.Info(fmt.Sprintf("默认Python版本信息 : %s", defaultPython.Version))

	// 初始化 Node 版本管理器
	nodeDir := filepath.Join(envDir, "node")
	m.nodeMgr = nodemanager.NewNodeManager(nodemanager.NVMConfig{
		RootDir: nodeDir,
		BaseUrl: "https://mirrors.huaweicloud.com/nodejs/",
	})
	if err := m.nodeMgr.Initialize(); err != nil {
		return fmt.Errorf("初始化 Node 版本管理器失败: %w", err)
	}

	defaultNode, err := m.nodeMgr.InstallDefault()
	if err != nil {
		return fmt.Errorf("安装默认 Node 版本失败: %w", err)
	}
	m.defaultNodeVersion = defaultNode

	m.isInitialized = true
	return nil
}

// ListInstalledPythonVersions 列出已安装的 Python 版本
func (m *EnvManager) ListInstalledPythonVersions() ([]string, error) {
	if err := m.Init(); err != nil {
		return nil, err
	}

	installed, err := m.pythonMgr.ListInstalledPythonVersions()
	if err != nil {
		return nil, err
	}

	versions := make([]string, len(installed))
	for i, v := range installed {
		versions[i] = v.Version
	}
	return versions, nil
}

// ListInstalledNodeVersions 列出已安装的 Node.js 版本
func (m *EnvManager) ListInstalledNodeVersions() ([]string, error) {
	if err := m.Init(); err != nil {
		return nil, err
	}

	installed, err := m.nodeMgr.GetInstalledVersions()
	if err != nil {
		return nil, err
	}

	versions := make([]string, len(installed))
	for i, v := range installed {
		versions[i] = v.Version
	}
	return versions, nil
}

// RunShellCommand 运行 Shell 命令
func (m *EnvManager) RunShellCommand(command string, shell string, cwd string, timeoutMs int, pythonVersion string, nodeVersion string) (*interfaces.ShellExecResult, error) {
	if err := m.Init(); err != nil {
		return nil, err
	}

	// 构建 PATH
	pythonPATH, err := m.JoinPythonPATH("", pythonVersion)
	if err != nil {
		return nil, err
	}
	nodePATH, err := m.JoinNodePATH(pythonPATH, nodeVersion)
	if err != nil {
		return nil, err
	}
	uvPATH, err := m.JoinUvPATH(nodePATH)
	if err != nil {
		return nil, err
	}

	pathDirs := []string{uvPATH}
	return m.process.RunShell(command, nil, shell, pathDirs, true, cwd, timeoutMs)
}

// JoinPythonPATH 合并 Python 环境变量
func (m *EnvManager) JoinPythonPATH(PATH string, version string) (string, error) {
	if err := m.Init(); err != nil {
		return "", err
	}

	if version == "" && m.defaultPythonVersion != nil {
		version = m.defaultPythonVersion.Version
	}
	if version == "" {
		installed, err := m.pythonMgr.InstallLatestLTS()
		if err != nil {
			return "", err
		}
		version = installed.Version
	}

	// 安装并获取 Python 版本信息
	if _, err := m.pythonMgr.InstallPythonVersion(version); err != nil {
		return "", err
	}
	versionInfo, err := m.pythonMgr.GetPythonVersionInfo(version)
	if err != nil {
		return "", err
	}
	if versionInfo == nil {
		return "", fmt.Errorf("Python 版本 %s 未找到", version)
	}

	pythonDir := filepath.Dir(versionInfo.Path)
	return JoinPATH(pythonDir, PATH), nil
}

// JoinNodePATH 合并 Node.js 环境变量
func (m *EnvManager) JoinNodePATH(PATH string, version string) (string, error) {
	if err := m.Init(); err != nil {
		return "", err
	}

	if version == "" && m.defaultNodeVersion != nil {
		version = m.defaultNodeVersion.Version
	}
	if version == "" {
		defaultNode, err := m.nodeMgr.InstallDefault()
		if err != nil {
			return "", err
		}
		version = defaultNode.Version
	}

	// 安装并获取 Node 版本信息
	if _, err := m.nodeMgr.Install(version); err != nil {
		return "", err
	}
	nodeVersion := m.nodeMgr.GetVersionPath(version)
	if nodeVersion == nil || !nodeVersion.Installed || nodeVersion.Path == "" {
		return "", fmt.Errorf("Node 版本 %s 未找到", version)
	}

	return JoinPATH(nodeVersion.NodeDir, PATH), nil
}

// JoinUvPATH 合并 Uv 环境变量
func (m *EnvManager) JoinUvPATH(PATH string) (string, error) {
	if err := m.Init(); err != nil {
		return "", err
	}

	uvPath := m.pythonMgr.UvManager.GetUvPath()
	uvDir := filepath.Dir(uvPath)
	return JoinPATH(uvDir, PATH), nil
}

// InstallNode 安装 Node.js 版本
func (m *EnvManager) InstallNode(version string) (string, error) {
	if err := m.Init(); err != nil {
		return "", err
	}

	nodeVersion, err := m.nodeMgr.Install(version)
	if err != nil {
		return "", err
	}
	return nodeVersion.Version, nil
}

// InstallPython 安装 Python 版本
func (m *EnvManager) InstallPython(version string) (string, error) {
	if err := m.Init(); err != nil {
		return "", err
	}

	return m.pythonMgr.InstallPythonVersion(version)
}
