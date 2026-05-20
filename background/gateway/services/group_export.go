package services

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/utils"
	"time"
)

// GroupExportService 智能体组导出服务
type GroupExportService struct {
	config       interfaces.IPowerClawConfig
	logger       interfaces.ILogger
	agentManager interfaces.IAgentManager
	skillManager interfaces.ISkillManager
}

// NewGroupExportService 创建智能体组导出服务实例
func NewGroupExportService() *GroupExportService {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	agentManager := serverids.GetAgentManager()
	skillManager := serverids.GetSkillManager()

	return &GroupExportService{
		config:       config,
		logger:       logger,
		agentManager: agentManager,
		skillManager: skillManager,
	}
}

// ExportGroup 导出智能体组
// @param groupName 组名称
// @returns 压缩包路径
func (s *GroupExportService) ExportGroup(groupName string) (string, error) {
	// 获取组信息
	groups := s.agentManager.GetGroups()
	var group *messages.AgentGroup
	for _, g := range groups {
		if g.Name == groupName {
			group = &g
			break
		}
	}
	if group == nil {
		return "", fmt.Errorf("组 %s 不存在", groupName)
	}

	// 创建临时导出目录
	exportId := fmt.Sprintf("%s_%d", groupName, time.Now().UnixMilli())
	tempDir := filepath.Join(s.config.GetRootDir(), ".tmp", "exports", exportId)
	if err := os.MkdirAll(tempDir, 0755); err != nil {
		return "", fmt.Errorf("创建临时目录失败: %w", err)
	}
	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("创建临时目录: %s", tempDir))
	}

	// 创建 group.json
	groupInfo := map[string]interface{}{
		"name":       group.Name,
		"describe":   group.Describe,
		"entryAgent": group.EntryAgent,
		"members":    group.Members,
		"exportedAt": time.Now().Format(time.RFC3339),
	}
	groupJsonData, err := json.MarshalIndent(groupInfo, "", "  ")
	if err != nil {
		return "", fmt.Errorf("序列化组信息失败: %w", err)
	}
	if err := os.WriteFile(filepath.Join(tempDir, "group.json"), groupJsonData, 0644); err != nil {
		return "", fmt.Errorf("创建 group.json 失败: %w", err)
	}
	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("创建 group.json，组成员数: %d", len(group.Members)))
	}

	// 收集所有需要导出的技能名称
	skillsToExport := make(map[string]bool)

	// 遍历并复制智能体
	agentsDir := filepath.Join(tempDir, "agents")
	if err := os.MkdirAll(agentsDir, 0755); err != nil {
		return "", fmt.Errorf("创建 agents 目录失败: %w", err)
	}

	for _, agentName := range group.Members {
		agent := s.agentManager.GetAgent(agentName)
		if agent == nil {
			if s.logger != nil {
				s.logger.Warn(fmt.Sprintf("智能体 %s 不存在，跳过", agentName))
			}
			continue
		}

		// 复制智能体目录
		sourceAgentDir := filepath.Join(s.config.GetRootDir(), "agents", agentName)
		targetAgentDir := filepath.Join(agentsDir, agentName)

		if err := copyDirectory(sourceAgentDir, targetAgentDir); err != nil {
			if s.logger != nil {
				s.logger.Warn(fmt.Sprintf("复制智能体 %s 失败: %v", agentName, err))
			}
			continue
		}

		// 收集智能体使用的技能
		if agent.Skills != nil {
			for _, skillName := range agent.Skills {
				skillsToExport[skillName] = true
			}
		}
	}

	// 遍历并复制技能
	skillsDir := filepath.Join(tempDir, "skills")
	if err := os.MkdirAll(skillsDir, 0755); err != nil {
		return "", fmt.Errorf("创建 skills 目录失败: %w", err)
	}

	for skillName := range skillsToExport {
		_, err := s.skillManager.GetSkill(skillName)
		if err != nil {
			if s.logger != nil {
				s.logger.Warn(fmt.Sprintf("技能 %s 不存在，跳过", skillName))
			}
			continue
		}

		// 复制技能目录
		sourceSkillDir := filepath.Join(s.config.GetRootDir(), "skills", skillName)
		targetSkillDir := filepath.Join(skillsDir, skillName)

		if err := copyDirectory(sourceSkillDir, targetSkillDir); err != nil {
			if s.logger != nil {
				s.logger.Warn(fmt.Sprintf("复制技能 %s 失败: %v", skillName, err))
			}
		}
	}

	// 创建压缩包
	zipPath := filepath.Join(s.config.GetRootDir(), ".tmp", "exports", fmt.Sprintf("%s.zip", exportId))
	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("开始创建压缩包: %s", zipPath))
	}

	if err := utils.CreateZipArchive(tempDir, zipPath); err != nil {
		return "", fmt.Errorf("创建压缩包失败: %w", err)
	}
	if s.logger != nil {
		s.logger.Info("压缩包创建完成")
	}

	// 清理临时目录
	os.RemoveAll(tempDir)
	if s.logger != nil {
		s.logger.Info("临时目录已清理")
		s.logger.Info(fmt.Sprintf("组 %s 导出成功: %s", groupName, zipPath))
	}

	return zipPath, nil
}

// copyDirectory 递归复制目录
func copyDirectory(src, dest string) error {
	// 确保目标目录存在
	if err := os.MkdirAll(dest, 0755); err != nil {
		return err
	}

	// 遍历源目录
	return filepath.Walk(src, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}

		// 获取相对路径
		relPath, err := filepath.Rel(src, path)
		if err != nil {
			return err
		}

		// 构建目标路径
		targetPath := filepath.Join(dest, relPath)

		if info.IsDir() {
			return os.MkdirAll(targetPath, 0755)
		}

		// 复制文件
		return copyFile(path, targetPath)
	})
}

// copyFile 复制单个文件
func copyFile(src, dest string) error {
	sourceFile, err := os.Open(src)
	if err != nil {
		return err
	}
	defer sourceFile.Close()

	// 确保目标目录存在
	destDir := filepath.Dir(dest)
	if err := os.MkdirAll(destDir, 0755); err != nil {
		return err
	}

	destFile, err := os.Create(dest)
	if err != nil {
		return err
	}
	defer destFile.Close()

	_, err = io.Copy(destFile, sourceFile)
	return err
}
