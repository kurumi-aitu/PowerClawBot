package pythonmanager

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// PythonVersionManager Python 版本管理器
type PythonVersionManager struct {
	// uv 管理器
	UvManager *UvManager
}

// NewPythonVersionManager 创建 Python 版本管理器
func NewPythonVersionManager(rootDir string, baseUrl string, indexUrl string, uvPythonInstallMirror string) *PythonVersionManager {
	return &PythonVersionManager{
		UvManager: NewUvManager(rootDir, baseUrl, indexUrl, uvPythonInstallMirror),
	}
}

// Init 初始化
func (m *PythonVersionManager) Init() error {
	_, err := m.UvManager.Install()
	return err
}

// ListPythonVersions 列出所有可用的 Python 版本
func (m *PythonVersionManager) ListPythonVersions() ([]PythonVersion, error) {
	output, err := m.UvManager.ExecuteUvCommand("python list")
	if err != nil {
		return nil, err
	}

	var versions []PythonVersion
	lines := strings.Split(output, "\n")

	for _, line := range lines {
		trimmedLine := strings.TrimSpace(line)
		if trimmedLine == "" {
			continue
		}

		if strings.HasPrefix(trimmedLine, "cpython-") || strings.HasPrefix(trimmedLine, "pypy-") {
			parts := strings.Fields(trimmedLine)
			if len(parts) >= 2 {
				version := parts[0]
				isLts := false
				for _, part := range parts {
					if strings.ToLower(part) == "lts" {
						isLts = true
						break
					}
				}
				versions = append(versions, PythonVersion{
					Version: version,
					IsLts:   isLts,
					Url:     "",
				})
			}
		}
	}

	return versions, nil
}

// ListInstalledPythonVersions 列出所有已安装的 Python 版本
func (m *PythonVersionManager) ListInstalledPythonVersions() ([]InstalledPython, error) {
	output, err := m.UvManager.ExecuteUvCommand("python list --only-installed")
	if err != nil {
		return nil, err
	}

	var installed []InstalledPython
	lines := strings.Split(output, "\n")
	seenVersions := make(map[string]bool)

	for _, line := range lines {
		trimmedLine := strings.TrimSpace(line)
		if trimmedLine == "" {
			continue
		}

		if strings.HasPrefix(trimmedLine, "cpython-") || strings.HasPrefix(trimmedLine, "pypy-") {
			parts := strings.Fields(trimmedLine)
			if len(parts) >= 2 {
				fullVersion := parts[0]
				if seenVersions[fullVersion] {
					continue
				}
				seenVersions[fullVersion] = true

				versionPath := parts[1]
				versionParts := strings.SplitN(fullVersion, "-", 2)
				name := versionParts[0]
				version := ""
				if len(versionParts) > 1 {
					version = versionParts[1]
				}

				installed = append(installed, InstalledPython{
					Name:    name,
					Version: version,
					Path:    versionPath,
				})
			}
		}
	}

	return installed, nil
}

// InstallPythonVersion 安装指定版本的 Python
func (m *PythonVersionManager) InstallPythonVersion(version string) (string, error) {
	installedVersions, err := m.ListInstalledPythonVersions()
	if err != nil {
		return "", err
	}

	// 检查是否已安装
	for _, v := range installedVersions {
		if strings.HasSuffix(v.Version, version) {
			return v.Path, nil
		}
	}

	_, err = m.UvManager.ExecuteUvCommand(fmt.Sprintf("python install %s", version))
	if err != nil {
		return "", err
	}

	return m.GetPythonVersionPath(version)
}

// GetPythonVersionPath 获取指定版本的 Python 路径
func (m *PythonVersionManager) GetPythonVersionPath(version string) (string, error) {
	installedVersions, err := m.ListInstalledPythonVersions()
	if err != nil {
		return "", err
	}

	for _, v := range installedVersions {
		if v.Version == version || strings.HasPrefix(v.Version, version+".") {
			return v.Path, nil
		}
	}

	return "", fmt.Errorf("Python 版本 %s 未安装", version)
}

// UninstallAllPythonVersions 卸载所有 Python 版本
func (m *PythonVersionManager) UninstallAllPythonVersions() error {
	_, err := m.UvManager.ExecuteUvCommand("python uninstall --all")
	return err
}

// UninstallPythonVersion 卸载指定版本的 Python
func (m *PythonVersionManager) UninstallPythonVersion(version string) error {
	_, err := m.UvManager.ExecuteUvCommand(fmt.Sprintf("python uninstall %s", version))
	return err
}

// sortVersionsDescending 对版本进行降序排序
func sortVersionsDescending(versions []InstalledPython) []InstalledPython {
	sort.Slice(versions, func(i, j int) bool {
		aVer := parseVersion(versions[i].Version)
		bVer := parseVersion(versions[j].Version)
		return compareVersions(aVer, bVer) > 0
	})
	return versions
}

// parseVersion 解析版本号
func parseVersion(version string) []int {
	parts := strings.Split(version, ".")
	result := make([]int, len(parts))
	for i, p := range parts {
		fmt.Sscanf(p, "%d", &result[i])
	}
	return result
}

// compareVersions 比较版本号，返回正数表示 a > b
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

// getSecondLatestStableVersion 获取次新级别的稳定版本
func (m *PythonVersionManager) getSecondLatestStableVersion() (string, error) {
	output, err := m.UvManager.ExecuteUvCommand("python list --all-versions")
	if err != nil {
		return "", err
	}

	lines := strings.Split(output, "\n")
	versionSet := make(map[string]bool)

	for _, line := range lines {
		trimmedLine := strings.TrimSpace(line)
		if strings.HasPrefix(trimmedLine, "cpython-3.") {
			// 提取 2 级版本号 (如 3.12)
			parts := strings.Split(trimmedLine, "-")
			if len(parts) >= 2 {
				versionParts := strings.Split(parts[1], ".")
				if len(versionParts) >= 2 {
					majorMinor := versionParts[0] + "." + versionParts[1]
					versionSet[majorMinor] = true
				}
			}
		}
	}

	if len(versionSet) == 0 {
		return "", fmt.Errorf("未找到可用的 Python 3.x 版本")
	}

	versions := make([]string, 0, len(versionSet))
	for v := range versionSet {
		versions = append(versions, v)
	}

	// 排序
	sort.Slice(versions, func(i, j int) bool {
		aVer := parseVersion(versions[i])
		bVer := parseVersion(versions[j])
		return compareVersions(aVer, bVer) > 0
	})

	// 返回次新版本
	if len(versions) > 1 {
		return versions[1], nil
	}
	return versions[0], nil
}

// InstallLatestLTS 安装最新的 LTS 版本
func (m *PythonVersionManager) InstallLatestLTS() (*InstalledPython, error) {
	installedVersions, err := m.ListInstalledPythonVersions()
	if err != nil {
		return nil, err
	}

	// 过滤 Python 3.x 版本
	var python3Versions []InstalledPython
	for _, v := range installedVersions {
		if strings.HasPrefix(v.Version, "3.") {
			python3Versions = append(python3Versions, v)
		}
	}

	if len(python3Versions) > 0 {
		sortVersionsDescending(python3Versions)
		return &python3Versions[0], nil
	}

	// 获取次新级别的稳定版本
	versionToInstall, err := m.getSecondLatestStableVersion()
	if err != nil {
		return nil, err
	}

	_, err = m.UvManager.ExecuteUvCommand(fmt.Sprintf("python install %s", versionToInstall))
	if err != nil {
		return nil, err
	}

	newInstalledVersions, err := m.ListInstalledPythonVersions()
	if err != nil {
		return nil, err
	}

	var newPython3Versions []InstalledPython
	for _, v := range newInstalledVersions {
		if strings.HasPrefix(v.Version, "3.") {
			newPython3Versions = append(newPython3Versions, v)
		}
	}

	if len(newPython3Versions) > 0 {
		sortVersionsDescending(newPython3Versions)
		return &newPython3Versions[0], nil
	}

	return nil, fmt.Errorf("无法找到安装的 LTS 版本")
}

// RunPythonFile 使用指定版本执行 Python 文件
func (m *PythonVersionManager) RunPythonFile(version string, filePath string) (string, error) {
	absPath, err := filepath.Abs(filePath)
	if err != nil {
		return "", err
	}

	if _, err := os.Stat(absPath); os.IsNotExist(err) {
		return "", fmt.Errorf("文件不存在: %s", absPath)
	}

	return m.UvManager.ExecuteUvCommand(fmt.Sprintf("run --python %s %s", version, absPath))
}

// GetPythonVersionInfo 获取指定版本的 Python 信息
func (m *PythonVersionManager) GetPythonVersionInfo(version string) (*InstalledPython, error) {
	installedVersions, err := m.ListInstalledPythonVersions()
	if err != nil {
		return nil, err
	}

	inputParts := strings.Split(version, ".")

	for _, v := range installedVersions {
		versionParts := strings.Split(v.Version, ".")

		// 比较前两级版本号
		if len(versionParts) >= 2 && len(inputParts) >= 2 {
			if versionParts[0] == inputParts[0] && versionParts[1] == inputParts[1] {
				return &v, nil
			}
		}
	}

	return nil, nil
}
