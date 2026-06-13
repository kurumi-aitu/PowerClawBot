package utils

import (
	"regexp"
	"strings"
)

// 预编译的正则表达式
var (
	// 匹配不支持的字符（保留中文、英文、数字、下划线、连字符）
	repoNameInvalidChars = regexp.MustCompile(`[^\p{Han}a-zA-Z0-9_\-]`)
	// 匹配连续的下划线
	repoNameMultiUnderscore = regexp.MustCompile(`_+`)
)

// SanitizeRepoName 清理仓库名称，使其符合 Git 仓库命名规范
// 支持中文、英文、数字、下划线、连字符
func SanitizeRepoName(name string) string {
	// 去除首尾空格
	name = strings.TrimSpace(name)

	// 将空格替换为下划线
	name = strings.ReplaceAll(name, " ", "_")

	// 移除不支持的字符（保留中文、英文、数字、下划线、连字符）
	name = repoNameInvalidChars.ReplaceAllString(name, "_")

	// 移除连续的下划线
	name = repoNameMultiUnderscore.ReplaceAllString(name, "_")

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
	repoName = repoNameMultiUnderscore.ReplaceAllString(repoName, "_")

	// 移除首尾的下划线
	repoName = strings.Trim(repoName, "_")

	return repoName
}
