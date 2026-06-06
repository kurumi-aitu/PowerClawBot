package pythonmanager

import (
	"archive/tar"
	"archive/zip"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"runtime"
	"strings"
)

const (
	// DefaultUvBaseUrl uv 默认下载地址
	DefaultUvBaseUrl = "https://github.com/astral-sh/uv/releases/download"
	// GitHubApiUrl GitHub API 地址
	GitHubApiUrl = "https://api.github.com/repos/astral-sh/uv/releases"
)

// UvRelease GitHub Release 信息
type UvRelease struct {
	TagName string `json:"tag_name"`
	Name    string `json:"name"`
}

// UvManager uv 管理器
type UvManager struct {
	// 最新版本号
	latestVersion string
	// uv 安装目录
	UvDir string
	// uv 缓存目录
	cacheDir string
	// python 安装目录
	pythonDir string
	// uv 工具目录
	toolDir string
	// 下载地址
	baseUrl string
	// PyPI 索引镜像源
	indexUrl string
	// uv 安装镜像地址
	uvPythonInstallMirror string
	logger                interfaces.ILogger
}

// NewUvManager 创建 uv 管理器
func NewUvManager(rootDir string, baseUrl string, indexUrl string, uvPythonInstallMirror string) *UvManager {
	if rootDir == "" {
		rootDir, _ = os.Getwd()
	}

	return &UvManager{
		UvDir:                 filepath.Join(rootDir, "uv"),
		cacheDir:              filepath.Join(rootDir, "uv_cache"),
		pythonDir:             filepath.Join(rootDir, "python"),
		toolDir:               filepath.Join(rootDir, "uv_tool"),
		baseUrl:               baseUrl,
		indexUrl:              indexUrl,
		uvPythonInstallMirror: uvPythonInstallMirror,
		logger:                serverids.GetLogger(),
	}
}

// getBaseUrl 获取下载地址
func (m *UvManager) getBaseUrl() string {
	if m.baseUrl != "" {
		return m.baseUrl
	}
	return DefaultUvBaseUrl
}

// isGitee 是否使用 Gitee 镜像
func (m *UvManager) isGitee() bool {
	return strings.Contains(m.getBaseUrl(), "gitee.com")
}

// getApiUrl 获取 API 地址
func (m *UvManager) getApiUrl() string {
	if m.isGitee() {
		owner, repo := m.getOwnerAndRepo()
		if owner != "" && repo != "" {
			return fmt.Sprintf("https://gitee.com/api/v5/repos/%s/%s/releases", owner, repo)
		}
	}
	return GitHubApiUrl
}

// getOwnerAndRepo 获取仓库所有者和名称
func (m *UvManager) getOwnerAndRepo() (string, string) {
	baseUrl := m.getBaseUrl()
	// 解析 gitee.com/owner/repo 格式
	parts := strings.Split(baseUrl, "/")
	for i, part := range parts {
		if part == "gitee.com" && i+2 < len(parts) {
			return parts[i+1], parts[i+2]
		}
	}
	return "", ""
}

// Install 安装 uv
func (m *UvManager) Install() (string, error) {
	if err := os.MkdirAll(m.UvDir, 0755); err != nil {
		return "", fmt.Errorf("创建 uv 目录失败: %w", err)
	}

	uvPath := m.GetUvPath()
	if _, err := os.Stat(uvPath); err == nil {
		return uvPath, nil
	}

	downloadUrl, err := m.getDownloadUrl()
	if err != nil {
		return "", fmt.Errorf("获取下载地址失败: %w", err)
	}

	archiveExt := ".tar.gz"
	if strings.HasSuffix(downloadUrl, ".zip") {
		archiveExt = ".zip"
	}
	archivePath := filepath.Join(m.UvDir, "uv-archive"+archiveExt)

	m.logger.Info("正在下载 uv from %s to %s", downloadUrl, archivePath)
	if err := m.downloadFile(downloadUrl, archivePath); err != nil {
		return "", fmt.Errorf("下载 uv 失败: %w", err)
	}

	m.logger.Info("正在解压 uv...")
	if err := m.extractArchive(archivePath, m.UvDir); err != nil {
		return "", fmt.Errorf("解压 uv 失败: %w", err)
	}

	os.Remove(archivePath)
	m.logger.Info("uv 安装完成")
	return uvPath, nil
}

// GetUvPath 获取 uv 可执行文件路径
func (m *UvManager) GetUvPath() string {
	uvBinary := "uv"
	if runtime.GOOS == "windows" {
		uvBinary = "uv.exe"
	}
	return filepath.Join(m.UvDir, uvBinary)
}

// getLatestVersion 获取最新版本号
func (m *UvManager) getLatestVersion() (string, error) {
	if m.latestVersion != "" {
		return m.latestVersion, nil
	}

	apiUrl := m.getApiUrl()
	resp, err := http.Get(apiUrl)
	if err != nil {
		return "", fmt.Errorf("获取版本列表失败: %w", err)
	}
	defer resp.Body.Close()

	var releases []UvRelease
	if err := json.NewDecoder(resp.Body).Decode(&releases); err != nil {
		return "", fmt.Errorf("解析版本列表失败: %w", err)
	}

	if len(releases) == 0 {
		return "", fmt.Errorf("无法获取 uv 版本列表")
	}

	m.latestVersion = releases[0].TagName
	if m.latestVersion == "" {
		return "", fmt.Errorf("无法获取 uv 版本")
	}

	return m.latestVersion, nil
}

// getDownloadUrl 获取下载地址
func (m *UvManager) getDownloadUrl() (string, error) {
	version, err := m.getLatestVersion()
	if err != nil {
		return "", err
	}

	var filename string
	switch runtime.GOOS {
	case "windows":
		if runtime.GOARCH == "amd64" {
			filename = "uv-x86_64-pc-windows-msvc.zip"
		} else {
			filename = "uv-aarch64-pc-windows-msvc.zip"
		}
	case "darwin":
		if runtime.GOARCH == "arm64" {
			filename = "uv-aarch64-apple-darwin.tar.gz"
		} else {
			filename = "uv-x86_64-apple-darwin.tar.gz"
		}
	default:
		if runtime.GOARCH == "arm64" {
			filename = "uv-aarch64-unknown-linux-gnu.tar.gz"
		} else {
			filename = "uv-x86_64-unknown-linux-gnu.tar.gz"
		}
	}

	baseUrl := m.getBaseUrl()
	return fmt.Sprintf("%s/%s/%s", baseUrl, version, filename), nil
}

// downloadFile 下载文件
func (m *UvManager) downloadFile(url string, outputPath string) error {
	resp, err := http.Get(url)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("下载失败: %d", resp.StatusCode)
	}

	out, err := os.Create(outputPath)
	if err != nil {
		return err
	}
	defer out.Close()

	_, err = io.Copy(out, resp.Body)
	return err
}

// extractArchive 解压文件
func (m *UvManager) extractArchive(archivePath string, targetDir string) error {
	if strings.HasSuffix(archivePath, ".zip") {
		return m.extractZip(archivePath, targetDir)
	}
	return m.extractTar(archivePath, targetDir)
}

// extractZip 解压 zip 文件
func (m *UvManager) extractZip(zipPath string, targetDir string) error {
	r, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer r.Close()

	// 检测第一层目录名（如果有）
	rootDir := ""
	for _, f := range r.File {
		name := filepath.ToSlash(f.Name)
		parts := strings.SplitN(name, "/", 2)
		if len(parts) >= 2 {
			rootDir = parts[0]
			break
		}
	}

	for _, f := range r.File {
		// 统一路径分隔符
		name := filepath.ToSlash(f.Name)

		var targetPath string
		if rootDir != "" {
			// 跳过第一层目录
			parts := strings.SplitN(name, "/", 2)
			if len(parts) < 2 {
				continue
			}
			targetPath = filepath.Join(targetDir, parts[1])
		} else {
			// 没有第一层目录，直接解压到目标目录
			targetPath = filepath.Join(targetDir, name)
		}

		if f.FileInfo().IsDir() {
			os.MkdirAll(targetPath, 0755)
			continue
		}

		// 确保目录存在
		if err := os.MkdirAll(filepath.Dir(targetPath), 0755); err != nil {
			return err
		}

		outFile, err := os.Create(targetPath)
		if err != nil {
			return err
		}

		rc, err := f.Open()
		if err != nil {
			outFile.Close()
			return err
		}

		_, err = io.Copy(outFile, rc)
		rc.Close()
		outFile.Close()
		if err != nil {
			return err
		}
	}

	return nil
}

// extractTar 解压 tar.gz 文件
func (m *UvManager) extractTar(tarPath string, targetDir string) error {
	f, err := os.Open(tarPath)
	if err != nil {
		return err
	}
	defer f.Close()

	gz, err := gzip.NewReader(f)
	if err != nil {
		return err
	}
	defer gz.Close()

	tr := tar.NewReader(gz)
	for {
		header, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}

		// 跳过第一层目录
		parts := strings.SplitN(header.Name, "/", 2)
		if len(parts) < 2 {
			continue
		}
		targetPath := filepath.Join(targetDir, parts[1])

		switch header.Typeflag {
		case tar.TypeDir:
			os.MkdirAll(targetPath, 0755)
		case tar.TypeReg:
			if err := os.MkdirAll(filepath.Dir(targetPath), 0755); err != nil {
				return err
			}
			outFile, err := os.Create(targetPath)
			if err != nil {
				return err
			}
			if _, err := io.Copy(outFile, tr); err != nil {
				outFile.Close()
				return err
			}
			outFile.Close()
			// 设置文件权限
			os.Chmod(targetPath, os.FileMode(header.Mode))
		}
	}

	// 设置 uv 可执行权限
	if runtime.GOOS != "windows" {
		uvPath := m.GetUvPath()
		os.Chmod(uvPath, 0755)
	}

	return nil
}

// IsInstalled 检查 uv 是否已安装
func (m *UvManager) IsInstalled() (bool, error) {
	uvPath := m.GetUvPath()
	_, err := os.Stat(uvPath)
	return err == nil, nil
}

// getNewPATH 获取新的 PATH 环境变量
func (m *UvManager) getNewPATH() string {
	path := os.Getenv("PATH")
	return m.UvDir + string(os.PathListSeparator) + path
}

// ExecuteUvCommand 执行 uv 命令
func (m *UvManager) ExecuteUvCommand(command string) (string, error) {
	installed, err := m.IsInstalled()
	if err != nil {
		return "", err
	}
	if !installed {
		return "", fmt.Errorf("uv 没有安装")
	}

	uvPath := m.GetUvPath()
	args := strings.Fields(command)

	cmd := exec.Command(uvPath, args...)
	cmd.Env = append(os.Environ(),
		fmt.Sprintf("UV_CACHE_DIR=%s", m.cacheDir),
		fmt.Sprintf("UV_TOOL_DIR=%s", m.toolDir),
		fmt.Sprintf("UV_PYTHON_INSTALL_DIR=%s", m.pythonDir),
		fmt.Sprintf("PATH=%s", m.getNewPATH()),
	)

	if m.uvPythonInstallMirror != "" {
		cmd.Env = append(cmd.Env, fmt.Sprintf("UV_PYTHON_INSTALL_MIRROR=%s", m.uvPythonInstallMirror))
	}

	if m.indexUrl != "" {
		cmd.Env = append(cmd.Env, fmt.Sprintf("UV_INDEX_URL=%s", m.indexUrl))
	}

	output, err := cmd.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("执行 uv 命令失败: %s, 错误: %w", string(output), err)
	}

	return string(output), nil
}
