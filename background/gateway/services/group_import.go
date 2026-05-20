package services

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/utils"
	"time"
)

// ConflictInfo 冲突信息
type ConflictInfo struct {
	HasConflict       bool     `json:"hasConflict"`
	GroupName         string   `json:"groupName,omitempty"`
	GroupExists       bool     `json:"groupExists,omitempty"`
	ConflictingAgents []string `json:"conflictingAgents"`
	ConflictingSkills []string `json:"conflictingSkills"`
}

// GroupImportService 智能体组导入服务
type GroupImportService struct {
	config       interfaces.IPowerClawConfig
	logger       interfaces.ILogger
	agentManager interfaces.IAgentManager
	skillManager interfaces.ISkillManager
}

// NewGroupImportService 创建智能体组导入服务实例
func NewGroupImportService() *GroupImportService {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	agentManager := serverids.GetAgentManager()
	skillManager := serverids.GetSkillManager()

	return &GroupImportService{
		config:       config,
		logger:       logger,
		agentManager: agentManager,
		skillManager: skillManager,
	}
}

// CheckConflicts 检查导入冲突
// @param zipPath ZIP 文件路径
// @returns 冲突信息
func (s *GroupImportService) CheckConflicts(zipPath string) (*ConflictInfo, error) {
	tempDir := filepath.Join(s.config.GetRootDir(), ".tmp", "imports", fmt.Sprintf("check_%d", time.Now().UnixMilli()))

	// 解压到临时目录
	if err := utils.ExtractZipArchive(zipPath, tempDir); err != nil {
		return nil, fmt.Errorf("解压失败: %w", err)
	}
	defer os.RemoveAll(tempDir)

	// 读取 group.json
	groupJsonPath := filepath.Join(tempDir, "group.json")
	groupData, err := readGroupJson(groupJsonPath)
	if err != nil {
		return nil, err
	}

	// 检查组是否存在
	groups := s.agentManager.GetGroups()
	groupExists := false
	for _, g := range groups {
		if g.Name == groupData["name"].(string) {
			groupExists = true
			break
		}
	}

	// 检查智能体冲突
	conflictingAgents := []string{}
	agentsDir := filepath.Join(tempDir, "agents")
	if entries, err := os.ReadDir(agentsDir); err == nil {
		for _, entry := range entries {
			if entry.IsDir() {
				agent := s.agentManager.GetAgent(entry.Name())
				if agent == nil {
					conflictingAgents = append(conflictingAgents, entry.Name())
				}
			}
		}
	}

	// 检查技能冲突
	conflictingSkills := []string{}
	skillsDir := filepath.Join(tempDir, "skills")
	if entries, err := os.ReadDir(skillsDir); err == nil {
		for _, entry := range entries {
			if entry.IsDir() {
				_, err := s.skillManager.GetSkill(entry.Name())
				if err == nil {
					conflictingSkills = append(conflictingSkills, entry.Name())
				}
			}
		}
	}

	hasConflict := groupExists || len(conflictingAgents) > 0 || len(conflictingSkills) > 0

	return &ConflictInfo{
		HasConflict:       hasConflict,
		GroupName:         groupData["name"].(string),
		GroupExists:       groupExists,
		ConflictingAgents: conflictingAgents,
		ConflictingSkills: conflictingSkills,
	}, nil
}

// ImportGroup 导入智能体组
// @param zipPath ZIP 文件路径
// @param overwrite 是否覆盖已存在的项
func (s *GroupImportService) ImportGroup(zipPath string, overwrite bool) error {
	tempDir := filepath.Join(s.config.GetRootDir(), ".tmp", "imports", fmt.Sprintf("import_%d", time.Now().UnixMilli()))

	// 解压到临时目录
	if err := utils.ExtractZipArchive(zipPath, tempDir); err != nil {
		return fmt.Errorf("解压失败: %w", err)
	}
	defer os.RemoveAll(tempDir)

	// 读取 group.json
	groupJsonPath := filepath.Join(tempDir, "group.json")
	groupData, err := readGroupJson(groupJsonPath)
	if err != nil {
		return err
	}

	groupName := groupData["name"].(string)
	describe, _ := groupData["describe"].(string)
	entryAgent, _ := groupData["entryAgent"].(string)
	membersRaw, _ := groupData["members"].([]interface{})
	members := make([]string, 0, len(membersRaw))
	for _, m := range membersRaw {
		if s, ok := m.(string); ok {
			members = append(members, s)
		}
	}

	// 如果不覆盖，检查冲突
	if !overwrite {
		conflicts, err := s.CheckConflicts(zipPath)
		if err != nil {
			return err
		}
		if conflicts.HasConflict {
			return fmt.Errorf("导入冲突，请选择是否覆盖")
		}
	}

	// 导入智能体
	agentsDir := filepath.Join(tempDir, "agents")
	if entries, err := os.ReadDir(agentsDir); err == nil {
		for _, entry := range entries {
			if entry.IsDir() {
				agentPath := filepath.Join(agentsDir, entry.Name())

				// 如果覆盖，先删除已存在的智能体
				if overwrite {
					if err := s.agentManager.DeleteAgent(entry.Name()); err != nil {
						if s.logger != nil {
							s.logger.Info(fmt.Sprintf("删除已存在的智能体: %s", entry.Name()))
						}
					}
				}

				// 添加智能体
				if err := s.agentManager.AddByDir(agentPath); err != nil {
					if s.logger != nil {
						s.logger.Warn(fmt.Sprintf("导入智能体 %s 失败: %v", entry.Name(), err))
					}
				} else {
					if s.logger != nil {
						s.logger.Info(fmt.Sprintf("导入智能体: %s", entry.Name()))
					}
				}
			}
		}
	}

	// 导入技能
	skillsDir := filepath.Join(tempDir, "skills")
	if entries, err := os.ReadDir(skillsDir); err == nil {
		for _, entry := range entries {
			if entry.IsDir() {
				skillPath := filepath.Join(skillsDir, entry.Name())

				// 如果覆盖，先删除已存在的技能
				if overwrite {
					if err := s.skillManager.DeleteSkill(entry.Name()); err != nil {
						if s.logger != nil {
							s.logger.Info(fmt.Sprintf("删除已存在的技能: %s", entry.Name()))
						}
					}
				}

				// 添加技能
				if err := s.skillManager.AddByDir(skillPath); err != nil {
					if s.logger != nil {
						s.logger.Warn(fmt.Sprintf("导入技能 %s 失败: %v", entry.Name(), err))
					}
				} else {
					if s.logger != nil {
						s.logger.Info(fmt.Sprintf("导入技能: %s", entry.Name()))
					}
				}
			}
		}
	}

	// 创建或更新组
	groups := s.agentManager.GetGroups()
	var existingGroup *messages.AgentGroup
	for _, g := range groups {
		if g.Name == groupName {
			existingGroup = &g
			break
		}
	}

	if existingGroup != nil && overwrite {
		// 更新组信息
		updates := map[string]interface{}{
			"describe":   describe,
			"entryAgent": entryAgent,
		}
		if _, err := s.agentManager.UpdateGroup(groupName, updates); err != nil {
			return fmt.Errorf("更新组失败: %w", err)
		}

		// 同步成员
		currentMembers := existingGroup.Members

		// 移除不在新列表中的成员
		for _, member := range currentMembers {
			found := false
			for _, newMember := range members {
				if member == newMember {
					found = true
					break
				}
			}
			if !found {
				if _, err := s.agentManager.RemoveMemberFromGroup(groupName, member); err != nil {
					if s.logger != nil {
						s.logger.Warn(fmt.Sprintf("移除成员 %s 失败: %v", member, err))
					}
				}
			}
		}

		// 添加新成员
		for _, member := range members {
			found := false
			for _, currentMember := range currentMembers {
				if member == currentMember {
					found = true
					break
				}
			}
			if !found {
				if _, err := s.agentManager.AddMemberToGroup(groupName, member); err != nil {
					if s.logger != nil {
						s.logger.Warn(fmt.Sprintf("添加成员 %s 失败: %v", member, err))
					}
				}
			}
		}

		if s.logger != nil {
			s.logger.Info(fmt.Sprintf("更新组: %s", groupName))
		}
	} else if existingGroup == nil {
		// 创建新组
		if _, err := s.agentManager.CreateGroup(groupName, describe, entryAgent); err != nil {
			return fmt.Errorf("创建组失败: %w", err)
		}

		// 添加成员
		for _, agentName := range members {
			if _, err := s.agentManager.AddMemberToGroup(groupName, agentName); err != nil {
				if s.logger != nil {
					s.logger.Warn(fmt.Sprintf("添加成员 %s 到组 %s 失败: %v", agentName, groupName, err))
				}
			}
		}

		if s.logger != nil {
			s.logger.Info(fmt.Sprintf("创建组: %s", groupName))
		}
	}

	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("组 %s 导入成功", groupName))
	}
	return nil
}

// readGroupJson 读取并解析 group.json 文件
func readGroupJson(filePath string) (map[string]interface{}, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, fmt.Errorf("读取 group.json 失败: %w", err)
	}

	var result map[string]interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil, fmt.Errorf("解析 group.json 失败: %w", err)
	}

	return result, nil
}
