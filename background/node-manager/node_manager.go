package nodemanager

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
	"sort"
	"strings"
)

const (
	// DefaultDownloadBaseUrl 默认下载地址
	DefaultDownloadBaseUrl = "https://mirrors.huaweicloud.com/nodejs/"
)

// NodeManager Node.js 管理器
type NodeManager struct {
	// Node.js 安装目录
	rootDir string
	// Node.js 管理器目录
	nvmDir string
	// Node.js 安装目录
	nodeDir string
	// Node.js 临时目录
	tempDir string
	// Node.js 下载镜像地址
	downloadBaseUrl string
	// Node.js 版本缓存
	versionCache []NodeVersionIndex
	logger       interfaces.ILogger
}

// NewNodeManager 创建 Node.js 管理器
func NewNodeManager(config NVMConfig) *NodeManager {
	rootDir := config.RootDir
	if rootDir == "" {
		rootDir, _ = os.Getwd()
	}
	rootDir, _ = filepath.Abs(rootDir)

	baseUrl := config.BaseUrl
	if baseUrl == "" {
		baseUrl = DefaultDownloadBaseUrl
	}
	if !strings.HasSuffix(baseUrl, "/") {
		baseUrl += "/"
	}

	return &NodeManager{
		rootDir:         rootDir,
		nvmDir:          filepath.Join(rootDir, ".nvm"),
		nodeDir:         filepath.Join(rootDir, ".nvm", "node"),
		tempDir:         filepath.Join(rootDir, ".nvm", "temp"),
		downloadBaseUrl: baseUrl,
		logger:          serverids.GetLogger(),
	}
}

// Initialize 初始化 Node.js 管理器
func (m *NodeManager) Initialize() error {
	dirs := []string{m.nvmDir, m.nodeDir, m.tempDir}
	for _, dir := range dirs {
		if err := os.MkdirAll(dir, 0755); err != nil {
			return fmt.Errorf("创建目录 %s 失败: %w", dir, err)
		}
	}

	// 初始化版本缓存
	versions, err := m.ListAllVersions()
	if err != nil {
		return err
	}
	m.versionCache = make([]NodeVersionIndex, len(versions))
	for i, v := range versions {
		m.versionCache[i] = NodeVersionIndex{
			Version: v.Version,
			Date:    v.Date,
			Files:   v.Files,
			Lts:     v.Lts,
		}
	}

	return nil
}

// getAllVersions 获取所有可用的 Node.js 版本
func (m *NodeManager) getAllVersions() ([]NodeVersionIndex, error) {
	if len(m.versionCache) > 0 {
		return m.versionCache, nil
	}

	req, err := http.NewRequest("GET", m.downloadBaseUrl+"index.json", nil)
	if err != nil {
		return nil, fmt.Errorf("获取版本列表失败: %w", err)
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("获取版本列表失败: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("获取版本列表失败，状态码: %d", resp.StatusCode)
	}

	var versions []NodeVersionIndex
	if err := json.NewDecoder(resp.Body).Decode(&versions); err != nil {
		return nil, fmt.Errorf("解析版本列表失败: %w", err)
	}

	m.versionCache = versions
	return versions, nil
}

// ListAllVersions 列出所有可用的 Node.js 版本
func (m *NodeManager) ListAllVersions() ([]NodeVersion, error) {
	allVersions, err := m.getAllVersions()
	if err != nil {
		return nil, err
	}

	installedVersions, err := m.GetInstalledVersions()
	if err != nil {
		return nil, err
	}

	installedMap := make(map[string]NodeVersion)
	for _, v := range installedVersions {
		installedMap[v.Version] = v
	}

	result := make([]NodeVersion, len(allVersions))
	for i, item := range allVersions {
		if installed, ok := installedMap[item.Version]; ok {
			result[i] = installed
		} else {
			result[i] = NodeVersion{
				Version:   item.Version,
				Lts:       item.Lts,
				Date:      item.Date,
				Files:     item.Files,
				Installed: false,
			}
		}
	}

	return result, nil
}

// GetInstalledVersions 获取已安装的 Node.js 版本
func (m *NodeManager) GetInstalledVersions() ([]NodeVersion, error) {
	if _, err := os.Stat(m.nodeDir); os.IsNotExist(err) {
		return nil, nil
	}

	entries, err := os.ReadDir(m.nodeDir)
	if err != nil {
		return nil, err
	}

	allVersions, err := m.getAllVersions()
	if err != nil {
		return nil, err
	}

	var result []NodeVersion
	for _, entry := range entries {
		if !entry.IsDir() || !strings.HasPrefix(entry.Name(), "v") {
			continue
		}

		version := entry.Name()
		versionPath := filepath.Join(m.nodeDir, version)

		// 查找版本信息
		var versionInfo *NodeVersionIndex
		for _, v := range allVersions {
			if v.Version == version {
				info := v
				versionInfo = &info
				break
			}
		}

		var nodePath, npmPath, npxPath string
		if runtime.GOOS == "windows" {
			nodePath = filepath.Join(versionPath, "node.exe")
			npmPath = filepath.Join(versionPath, "npm")
			npxPath = filepath.Join(versionPath, "npx")
		} else {
			nodePath = filepath.Join(versionPath, "bin", "node")
			npmPath = filepath.Join(versionPath, "bin", "npm")
			npxPath = filepath.Join(versionPath, "bin", "npx")
		}

		nodeVersion := NodeVersion{
			Version:   version,
			Installed: true,
			NodeDir:   versionPath,
			Path:      nodePath,
			NpmPath:   npmPath,
			NpxPath:   npxPath,
		}

		if versionInfo != nil {
			nodeVersion.Lts = versionInfo.Lts
			nodeVersion.Date = versionInfo.Date
			nodeVersion.Files = versionInfo.Files
		}

		result = append(result, nodeVersion)
	}

	return result, nil
}

// getPlatform 获取当前平台
func (m *NodeManager) getPlatform() string {
	return runtime.GOOS
}

// getArch 获取当前架构
func (m *NodeManager) getArch() string {
	return runtime.GOARCH
}

// GetDownloadUrl 获取下载地址
func (m *NodeManager) GetDownloadUrl(version string) (string, error) {
	versionUrl := fmt.Sprintf("%sv%s/", m.downloadBaseUrl, version)

	req, err := http.NewRequest("GET", versionUrl, nil)
	if err != nil {
		return "", fmt.Errorf("获取版本页面失败: %w", err)
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("获取版本页面失败: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("获取版本页面失败，状态码: %d", resp.StatusCode)
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", err
	}

	html := string(body)
	osName := m.getPlatform()
	arch := m.getArch()

	// 解析下载链接
	links := parseDownloadLinks(html)

	// 根据平台和架构选择最佳链接
	bestLink := selectBestLink(links, osName, arch)
	if bestLink == "" {
		return "", fmt.Errorf("未找到合适的下载链接，无法缓存环境 %s", version)
	}

	return versionUrl + bestLink, nil
}

// parseDownloadLinks 解析下载链接
func parseDownloadLinks(html string) []string {
	var links []string
	// 简单的链接解析
	lines := strings.Split(html, "\n")
	for _, line := range lines {
		if strings.Contains(line, "href=") {
			// 提取 href 属性值
			start := strings.Index(line, `href="`)
			if start == -1 {
				continue
			}
			start += 6
			end := strings.Index(line[start:], `"`)
			if end == -1 {
				continue
			}
			href := line[start : start+end]

			// 过滤下载链接
			if strings.HasSuffix(href, ".zip") ||
				strings.HasSuffix(href, ".tar.gz") ||
				strings.HasSuffix(href, ".tar.xz") ||
				strings.HasSuffix(href, ".tgz") {
				links = append(links, href)
			}
		}
	}
	return links
}

// selectBestLink 选择最佳下载链接
func selectBestLink(links []string, osName, arch string) string {
	for _, link := range links {
		lowerLink := strings.ToLower(link)

		switch osName {
		case "windows":
			if arch == "amd64" && strings.Contains(lowerLink, "win-x64") && strings.HasSuffix(lowerLink, ".zip") {
				return link
			}
			if arch == "arm64" && strings.Contains(lowerLink, "win-arm64") && strings.HasSuffix(lowerLink, ".zip") {
				return link
			}
		case "darwin":
			if arch == "arm64" && strings.Contains(lowerLink, "darwin-arm64") && strings.HasSuffix(lowerLink, ".tar.gz") {
				return link
			}
			if arch == "amd64" && strings.Contains(lowerLink, "darwin-x64") && strings.HasSuffix(lowerLink, ".tar.gz") {
				return link
			}
		default: // linux
			if arch == "arm64" && strings.Contains(lowerLink, "linux-arm64") {
				return link
			}
			if arch == "amd64" && strings.Contains(lowerLink, "linux-x64") {
				return link
			}
		}
	}

	// 回退：返回第一个匹配的链接
	if len(links) > 0 {
		return links[0]
	}
	return ""
}

// normalizeVersion 标准化版本号
func (m *NodeManager) normalizeVersion(version string) string {
	if !strings.HasPrefix(version, "v") {
		return "v" + version
	}
	return version
}

// GetVersionPath 获取指定版本的路径
func (m *NodeManager) GetVersionPath(version string) *NodeVersion {
	normalizedVersion := m.normalizeVersion(version)
	for _, item := range m.versionCache {
		if item.Version == normalizedVersion {
			return &NodeVersion{
				Version: item.Version,
				Lts:     item.Lts,
				Date:    item.Date,
				Files:   item.Files,
			}
		}
	}
	return nil
}

// downloadWithProgress 下载文件并显示进度
func (m *NodeManager) downloadWithProgress(url string, filePath string) error {
	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("下载失败: %d", resp.StatusCode)
	}

	out, err := os.Create(filePath)
	if err != nil {
		return err
	}
	defer out.Close()

	_, err = io.Copy(out, resp.Body)
	return err
}

// extractFile 解压下载的文件
func (m *NodeManager) extractFile(filePath string, targetDir string) error {
	if strings.HasSuffix(filePath, ".zip") {
		return m.extractZip(filePath, targetDir)
	} else if strings.HasSuffix(filePath, ".tar.gz") || strings.HasSuffix(filePath, ".tgz") {
		return m.extractTarGz(filePath, targetDir)
	} else if strings.HasSuffix(filePath, ".tar.xz") {
		return m.extractTarXz(filePath, targetDir)
	}
	return fmt.Errorf("不支持的文件格式: %s", filePath)
}

// extractZip 解压 zip 文件
func (m *NodeManager) extractZip(zipPath string, targetDir string) error {
	r, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer r.Close()

	for _, f := range r.File {
		// 跳过第一层目录
		parts := strings.SplitN(f.Name, "/", 2)
		if len(parts) < 2 {
			continue
		}
		targetPath := filepath.Join(targetDir, parts[1])

		if f.FileInfo().IsDir() {
			os.MkdirAll(targetPath, 0755)
			continue
		}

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

// extractTarGz 解压 tar.gz 文件
func (m *NodeManager) extractTarGz(tarPath string, targetDir string) error {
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

	return m.extractTarReader(gz, targetDir)
}

// extractTarXz 解压 tar.xz 文件
func (m *NodeManager) extractTarXz(tarPath string, targetDir string) error {
	// 使用系统命令解压 tar.xz
	cmd := exec.Command("tar", "-xf", tarPath, "-C", targetDir, "--strip-components=1")
	return cmd.Run()
}

// extractTarReader 解压 tar 读取器
func (m *NodeManager) extractTarReader(r io.Reader, targetDir string) error {
	tr := tar.NewReader(r)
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
			os.Chmod(targetPath, os.FileMode(header.Mode))
		}
	}

	return nil
}

// Install 安装指定版本的 Node.js
func (m *NodeManager) Install(version string) (*NodeVersion, error) {
	normalizedVersion := m.normalizeVersion(version)
	nodeVersion := m.GetVersionPath(version)

	if nodeVersion == nil {
		return nil, fmt.Errorf("版本 %s 不存在", normalizedVersion)
	}

	if nodeVersion.Installed {
		m.logger.Info("版本 %s 已经安装", normalizedVersion)
		return nodeVersion, nil
	}

	m.logger.Info("开始安装 Node.js %s...", normalizedVersion)

	downloadUrl, err := m.GetDownloadUrl(strings.TrimPrefix(version, "v"))
	if err != nil {
		return nil, err
	}

	fileName := filepath.Base(downloadUrl)
	tempFilePath := filepath.Join(m.tempDir, fileName)
	versionPath := filepath.Join(m.nodeDir, normalizedVersion)

	m.logger.Info("下载地址: %s", downloadUrl)
	if err := m.downloadWithProgress(downloadUrl, tempFilePath); err != nil {
		return nil, fmt.Errorf("下载失败: %w", err)
	}
	m.logger.Info("下载完成")

	m.logger.Info("解压文件...")
	if err := os.MkdirAll(versionPath, 0755); err != nil {
		return nil, err
	}
	if err := m.extractFile(tempFilePath, versionPath); err != nil {
		return nil, fmt.Errorf("解压失败: %w", err)
	}
	m.logger.Info("解压完成")

	os.Remove(tempFilePath)
	m.logger.Info("✓ Node.js %s 安装成功", normalizedVersion)

	// 构建返回结果
	var nodePath, npmPath, npxPath string
	if runtime.GOOS == "windows" {
		nodePath = filepath.Join(versionPath, "node.exe")
		npmPath = filepath.Join(versionPath, "npm")
		npxPath = filepath.Join(versionPath, "npx")
	} else {
		nodePath = filepath.Join(versionPath, "bin", "node")
		npmPath = filepath.Join(versionPath, "bin", "npm")
		npxPath = filepath.Join(versionPath, "bin", "npx")
	}

	result := &NodeVersion{
		Version:   normalizedVersion,
		Lts:       nodeVersion.Lts,
		Date:      nodeVersion.Date,
		Files:     nodeVersion.Files,
		Installed: true,
		NodeDir:   versionPath,
		Path:      nodePath,
		NpmPath:   npmPath,
		NpxPath:   npxPath,
	}

	return result, nil
}

// InstallDefault 安装默认的 LTS 版本
func (m *NodeManager) InstallDefault() (*NodeVersion, error) {
	installedVersions, err := m.GetInstalledVersions()
	if err != nil {
		return nil, err
	}

	if len(installedVersions) > 0 {
		// 排序选择最新版本
		sort.Slice(installedVersions, func(i, j int) bool {
			aVer := parseVersion(installedVersions[i].Version)
			bVer := parseVersion(installedVersions[j].Version)
			return compareVersions(aVer, bVer) > 0
		})

		m.logger.Info("✓ 使用已安装的版本: %s", installedVersions[0].Version)
		return &installedVersions[0], nil
	}

	// 没有已安装的版本，尝试安装 LTS 版本
	allVersions, err := m.ListAllVersions()
	if err != nil {
		return nil, err
	}

	var ltsVersions []NodeVersion
	for _, v := range allVersions {
		if v.IsLTS() {
			ltsVersions = append(ltsVersions, v)
		}
	}

	if len(ltsVersions) == 0 {
		return nil, fmt.Errorf("未找到 LTS 版本")
	}

	m.logger.Info("找到 %d 个 LTS 版本，将依次尝试安装", len(ltsVersions))

	var lastError error
	for _, ltsVersion := range ltsVersions {
		m.logger.Info("尝试安装 LTS 版本: %s", ltsVersion.Version)
		result, err := m.Install(ltsVersion.Version)
		if err != nil {
			lastError = err
			m.logger.Info("✗ 安装 %s 失败: %v", ltsVersion.Version, err)
			m.logger.Info("将尝试下一个 LTS 版本...")
			continue
		}
		m.logger.Info("✓ 成功安装 LTS 版本: %s", ltsVersion.Version)
		return result, nil
	}

	return nil, fmt.Errorf("所有 LTS 版本安装均失败。最后一次错误: %v", lastError)
}

// Uninstall 删除指定版本的 Node.js
func (m *NodeManager) Uninstall(version string) error {
	normalizedVersion := m.normalizeVersion(version)
	nodeVersion := m.GetVersionPath(version)

	if nodeVersion == nil || !nodeVersion.Installed || nodeVersion.NodeDir == "" {
		m.logger.Info("版本 %s 未安装", normalizedVersion)
		return nil
	}

	if err := os.RemoveAll(nodeVersion.NodeDir); err != nil {
		return err
	}

	m.logger.Info("✓ 已删除版本 %s", normalizedVersion)
	return nil
}

// UninstallAll 删除所有已安装的 Node.js 版本
func (m *NodeManager) UninstallAll() error {
	installedVersions, err := m.GetInstalledVersions()
	if err != nil {
		return err
	}

	if len(installedVersions) == 0 {
		m.logger.Info("没有已安装的版本")
		return nil
	}

	m.logger.Info("将删除 %d 个已安装的版本", len(installedVersions))

	for _, version := range installedVersions {
		if err := m.Uninstall(version.Version); err != nil {
			return err
		}
	}

	m.logger.Info("✓ 已删除所有版本")
	return nil
}

// resolveVersion 解析版本号，支持通配符格式
func (m *NodeManager) resolveVersion(version string) (string, error) {
	if strings.Contains(version, ".x") {
		installedVersions, err := m.GetInstalledVersions()
		if err != nil {
			return "", err
		}

		majorVersion := strings.Replace(version, ".x", "", 1)
		normalizedMajor := m.normalizeVersion(majorVersion)

		var matchingVersions []NodeVersion
		for _, v := range installedVersions {
			if strings.HasPrefix(v.Version, normalizedMajor) {
				matchingVersions = append(matchingVersions, v)
			}
		}

		if len(matchingVersions) == 0 {
			return "", nil
		}

		// 排序
		sort.Slice(matchingVersions, func(i, j int) bool {
			aVer := parseVersion(matchingVersions[i].Version)
			bVer := parseVersion(matchingVersions[j].Version)
			return compareVersions(aVer, bVer) > 0
		})

		return matchingVersions[0].Version, nil
	}

	return m.normalizeVersion(version), nil
}

// GetNodeExecutablePath 获取指定版本的 Node.js 可执行文件路径
func (m *NodeManager) GetNodeExecutablePath(version string) (string, error) {
	resolvedVersion, err := m.resolveVersion(version)
	if err != nil {
		return "", err
	}

	if resolvedVersion == "" {
		return "", nil
	}

	versionPath := filepath.Join(m.nodeDir, resolvedVersion)
	if _, err := os.Stat(versionPath); os.IsNotExist(err) {
		return "", nil
	}

	var nodeExecutable string
	if runtime.GOOS == "windows" {
		nodeExecutable = filepath.Join(versionPath, "node.exe")
	} else {
		nodeExecutable = filepath.Join(versionPath, "bin", "node")
	}

	if _, err := os.Stat(nodeExecutable); os.IsNotExist(err) {
		return "", nil
	}

	return nodeExecutable, nil
}

// RunScript 使用指定版本的 Node.js 执行脚本
func (m *NodeManager) RunScript(version string, scriptPath string, args []string) error {
	normalizedVersion := m.normalizeVersion(version)
	nodeVersion := m.GetVersionPath(version)

	if nodeVersion == nil || !nodeVersion.Installed || nodeVersion.Path == "" {
		return fmt.Errorf("版本 %s 未安装", normalizedVersion)
	}

	if _, err := os.Stat(nodeVersion.Path); os.IsNotExist(err) {
		return fmt.Errorf("Node.js 可执行文件未找到: %s", nodeVersion.Path)
	}

	if _, err := os.Stat(scriptPath); os.IsNotExist(err) {
		return fmt.Errorf("脚本文件未找到: %s", scriptPath)
	}

	cmdArgs := append([]string{scriptPath}, args...)
	cmd := exec.Command(nodeVersion.Path, cmdArgs...)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Stdin = os.Stdin

	return cmd.Run()
}

// parseVersion 解析版本号
func parseVersion(version string) []int {
	version = strings.TrimPrefix(version, "v")
	parts := strings.Split(version, ".")
	result := make([]int, len(parts))
	for i, p := range parts {
		fmt.Sscanf(p, "%d", &result[i])
	}
	return result
}

// compareVersions 比较版本号
func compareVersions(a, b []int) int {
	maxLen := len(a)
	if len(b) > maxLen {
		maxLen = len(b)
	}
	for i := 0; i < maxLen; i++ {
		aNum := 0
		bNum := 0
		if i < len(a) {
			aNum = a[i]
		}
		if i < len(b) {
			bNum = b[i]
		}
		if aNum != bNum {
			return aNum - bNum
		}
	}
	return 0
}
