package ai

import (
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/messages"
	"regexp"
	"strings"
)

// LoadSkill 从目录加载技能
func LoadSkill(skillDir string) (messages.Skill, error) {
	skill := messages.Skill{
		RootDir:   skillDir,
		IsEnabled: true,
		Global:    true,
	}

	// 查找 SKILL.md 文件（兼容大小写）
	skillMdPath, err := findFirstExistingFile(skillDir, []string{"skill.md", "SKILL.md", "SKILL.MD", "skill.MD"})
	if err != nil {
		return skill, err
	}
	skill.SkillFileName = filepath.Base(skillMdPath)

	content, err := os.ReadFile(skillMdPath)
	if err != nil {
		return skill, err
	}

	// 解析技能文件内容
	if !parseSkillContent(string(content), &skill) {
		return skill, fmt.Errorf("技能文件内容格式错误")
	}

	if skill.Name == "" && skill.Describe == "" {
		return skill, nil // 不报错，只是没有名称和描述
	}
	if skill.Name == "" {
		skill.Name = filepath.Base(skillDir)
	}

	return skill, nil
}

// parseSkillContent 解析技能文件内容（frontmatter 格式）
func parseSkillContent(content string, skill *messages.Skill) bool {
	// 匹配 frontmatter: ---\n...\n---\n...
	frontMatterRegex := regexp.MustCompile(`^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$`)
	match := frontMatterRegex.FindStringSubmatch(content)

	if match != nil {
		yamlContent := match[1]
		promptContent := match[2]

		// 解析 name
		nameRegex := regexp.MustCompile(`(?m)^name:\s*(.+)$`)
		if nameMatch := nameRegex.FindStringSubmatch(yamlContent); nameMatch != nil {
			skill.Name = strings.TrimSpace(nameMatch[1])
		}

		// 解析 description
		descRegex := regexp.MustCompile(`(?m)^description:\s*(.+)$`)
		if descMatch := descRegex.FindStringSubmatch(yamlContent); descMatch != nil {
			skill.Describe = strings.TrimSpace(descMatch[1])
		}

		skill.Prompt = strings.TrimSpace(promptContent)
		return true
	}
	return false
}

// findFirstExistingFile 按照优先级查找第一个存在的文件
func findFirstExistingFile(dir string, fileNames []string) (string, error) {
	for _, fileName := range fileNames {
		filePath := filepath.Join(dir, fileName)
		if _, err := os.Stat(filePath); err == nil {
			return filePath, nil
		}
	}
	// 如果都不存在，返回第一个文件名的路径
	return filepath.Join(dir, fileNames[0]), nil
}

// GenerateSkillContent 生成技能文件内容
func GenerateSkillContent(skill messages.Skill) string {
	return "---\nname: " + skill.Name + "\ndescription: " + skill.Describe + "\n---\n\n" + skill.Prompt
}

// LoadSkillResource 加载技能资源文件
func LoadSkillResource(skillDir string, resourcePath string) (string, error) {
	return loadFileFromSkillDir(skillDir, resourcePath, "resources")
}

// LoadSkillData 加载技能数据文件
func LoadSkillData(skillDir string, dataPath string) (string, error) {
	return loadFileFromSkillDir(skillDir, dataPath, "datas")
}

// loadFileFromSkillDir 从技能目录加载文件
func loadFileFromSkillDir(skillDir string, filePath string, subDir string) (string, error) {
	// 尝试绝对路径
	if _, err := os.Stat(filePath); err == nil {
		data, err := os.ReadFile(filePath)
		if err != nil {
			return "", err
		}
		return string(data), nil
	}

	// 尝试 skillDir/filePath
	relPath := filepath.Join(skillDir, filePath)
	if _, err := os.Stat(relPath); err == nil {
		data, err := os.ReadFile(relPath)
		if err != nil {
			return "", err
		}
		return string(data), nil
	}

	// 尝试 skillDir/subDir/filePath
	subPath := filepath.Join(skillDir, subDir, filePath)
	if _, err := os.Stat(subPath); err == nil {
		data, err := os.ReadFile(subPath)
		if err != nil {
			return "", err
		}
		return string(data), nil
	}

	return "", os.ErrNotExist
}
