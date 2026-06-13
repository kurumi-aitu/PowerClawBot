package utils

import (
	"regexp"
	"strings"
)

// SanitizeRepoName 清理仓库名称，使其符合 Git 仓库命名规范
// 支持中文、英文、数字、下划线、连字符
func SanitizeRepoName(name string) string {
	// 去除首尾空格
	name = strings.TrimSpace(name)

	// 将空格替换为下划线
	name = strings.ReplaceAll(name, " ", "_")

	// 移除不支持的字符（保留中文、英文、数字、下划线、连字符）
	reg := regexp.MustCompile(`[^\p{Han}a-zA-Z0-9_\-]`)
	name = reg.ReplaceAllString(name, "_")

	// 移除连续的下划线
	reg = regexp.MustCompile(`_+`)
	name = reg.ReplaceAllString(name, "_")

	// 移除首尾的下划线
	name = strings.Trim(name, "_")

	// 如果结果为空，使用默认名称
	if name == "" {
		name = "project"
	}

	return name
}

// GenerateRepoName 生成仓库名称
// 格式: username_projectName_applicationName
func GenerateRepoName(username, projectName, appName string) string {
	username = SanitizeRepoName(username)
	projectName = SanitizeRepoName(projectName)
	appName = SanitizeRepoName(appName)

	// 组合名称
	repoName := username + "_" + projectName + "_" + appName

	// 移除连续的下划线
	reg := regexp.MustCompile(`_+`)
	repoName = reg.ReplaceAllString(repoName, "_")

	// 移除首尾的下划线
	repoName = strings.Trim(repoName, "_")

	return repoName
}
