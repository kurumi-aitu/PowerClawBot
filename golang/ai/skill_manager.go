package ai

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"sync"

	serverids "power-claw-bot/common/serverIds"
)

// skillsConfig skills.json 配置文件结构
type skillsConfig struct {
	DisabledSkills []string `json:"disabledSkills,omitempty"`
}

// SkillManager 技能管理器实现
type SkillManager struct {
	skills         []messages.Skill
	disabledSkills []string
	config         interfaces.IPowerClawConfig
	logger         interfaces.ILogger
	mu             sync.Mutex
}

// NewSkillManager 创建技能管理器
func NewSkillManager() *SkillManager {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()

	return &SkillManager{
		skills:         make([]messages.Skill, 0),
		disabledSkills: make([]string, 0),
		config:         config,
		logger:         logger,
	}
}

// GetSkills 获取已加载的技能
func (sm *SkillManager) GetSkills() []messages.Skill {
	return sm.skills
}

// LoadSkillsToMemory 加载技能到内存
func (sm *SkillManager) LoadSkillsToMemory() error {
	skillsDir := filepath.Join(sm.config.GetRootDir(), "skills")

	// 确保目录存在
	if _, err := os.Stat(skillsDir); os.IsNotExist(err) {
		if err := os.MkdirAll(skillsDir, 0755); err != nil {
			return err
		}
		if sm.logger != nil {
			sm.logger.Info(fmt.Sprintf("创建技能目录: %s", skillsDir))
		}
	}

	// 读取技能目录下的所有子目录
	entries, err := os.ReadDir(skillsDir)
	if err != nil {
		return err
	}

	// 加载每个技能
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		skillPath := filepath.Join(skillsDir, entry.Name())
		skill, err := LoadSkill(skillPath)
		if err != nil {
			if sm.logger != nil {
				sm.logger.Error(fmt.Sprintf("加载技能失败 %s", skillPath), err)
			}
			continue
		}
		sm.skills = append(sm.skills, skill)
	}

	// 读取 skills.json 配置文件
	skillsJsonPath := filepath.Join(skillsDir, "skills.json")
	sm.loadSkillsConfig(skillsJsonPath)

	return nil
}

// loadSkillsConfig 加载 skills.json 配置
func (sm *SkillManager) loadSkillsConfig(skillsJsonPath string) {
	// 检查文件是否存在
	if _, err := os.Stat(skillsJsonPath); os.IsNotExist(err) {
		emptyConfig := skillsConfig{DisabledSkills: []string{}}
		data, _ := json.MarshalIndent(emptyConfig, "", "  ")
		os.WriteFile(skillsJsonPath, data, 0644)
		if sm.logger != nil {
			sm.logger.Info(fmt.Sprintf("创建空配置文件: %s", skillsJsonPath))
		}
		sm.disabledSkills = []string{}
		return
	}

	data, err := os.ReadFile(skillsJsonPath)
	if err != nil {
		sm.disabledSkills = []string{}
		return
	}

	var cfg skillsConfig
	if err := json.Unmarshal(data, &cfg); err != nil {
		sm.disabledSkills = []string{}
		return
	}

	sm.disabledSkills = cfg.DisabledSkills
	if sm.disabledSkills == nil {
		sm.disabledSkills = []string{}
	}

	// 设置技能的 isEnabled 状态
	for _, disabledName := range sm.disabledSkills {
		for i := range sm.skills {
			if sm.skills[i].Name == disabledName {
				sm.skills[i].IsEnabled = boolPtr(false)
				if sm.logger != nil {
					sm.logger.Info(fmt.Sprintf("技能 %s 已被禁用", disabledName))
				}
				break
			}
		}
	}
}

// GetSkill 获取技能
func (sm *SkillManager) GetSkill(skillName string) (*messages.Skill, error) {
	for i := range sm.skills {
		if sm.skills[i].Name == skillName {
			return &sm.skills[i], nil
		}
	}
	return nil, fmt.Errorf("技能不存在: %s", skillName)
}

// GetEnabledSkills 获取所有启用的技能
func (sm *SkillManager) GetEnabledSkills() []messages.Skill {
	var result []messages.Skill
	for _, skill := range sm.skills {
		if skill.IsEnabled == nil || *skill.IsEnabled {
			result = append(result, skill)
		}
	}
	return result
}

// CreateSkill 创建技能
func (sm *SkillManager) CreateSkill(skill messages.Skill) (*messages.Skill, error) {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	// 检查是否已存在同名技能
	for _, s := range sm.skills {
		if s.Name == skill.Name {
			return nil, fmt.Errorf("技能已存在: %s", skill.Name)
		}
	}

	// 创建技能目录
	skillDir := filepath.Join(sm.config.GetRootDir(), "skills", skill.Name)
	if err := os.MkdirAll(skillDir, 0755); err != nil {
		return nil, err
	}

	// 保存 SKILL.md
	skillContent := GenerateSkillContent(skill)
	skillMdPath := filepath.Join(skillDir, "SKILL.md")
	if err := os.WriteFile(skillMdPath, []byte(skillContent), 0644); err != nil {
		return nil, err
	}

	// 重新加载技能
	loadedSkill, err := LoadSkill(skillDir)
	if err != nil {
		return nil, err
	}

	sm.skills = append(sm.skills, loadedSkill)
	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("技能已创建: %s", loadedSkill.Name))
	}

	return &loadedSkill, nil
}

// DeleteSkill 删除技能
func (sm *SkillManager) DeleteSkill(skillName string) error {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	for i, s := range sm.skills {
		if s.Name == skillName {
			sm.skills = append(sm.skills[:i], sm.skills[i+1:]...)
			break
		}
	}

	skillDir := filepath.Join(sm.config.GetRootDir(), "skills", skillName)
	os.RemoveAll(skillDir)
	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("技能已删除: %s", skillName))
	}

	return nil
}

// UpdateSkill 更新技能
func (sm *SkillManager) UpdateSkill(skill messages.Skill) (*messages.Skill, error) {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	found := false
	for i := range sm.skills {
		if sm.skills[i].Name == skill.Name {
			sm.skills[i].Describe = skill.Describe
			sm.skills[i].Prompt = skill.Prompt
			if skill.IsEnabled != nil {
				sm.skills[i].IsEnabled = skill.IsEnabled
			}
			found = true
			break
		}
	}
	if !found {
		return nil, fmt.Errorf("技能不存在: %s", skill.Name)
	}

	// 更新文件
	skillDir := filepath.Join(sm.config.GetRootDir(), "skills", skill.Name)
	skillContent := GenerateSkillContent(skill)
	skillMdPath := filepath.Join(skillDir, "skill.md")
	os.WriteFile(skillMdPath, []byte(skillContent), 0644)

	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("技能已更新: %s", skill.Name))
	}

	return &skill, nil
}

// DisableSkill 禁用技能
func (sm *SkillManager) DisableSkill(skillName string) error {
	return sm.modifyState(skillName, false)
}

// EnableSkill 启用技能
func (sm *SkillManager) EnableSkill(skillName string) error {
	return sm.modifyState(skillName, true)
}

// modifyState 修改技能状态
func (sm *SkillManager) modifyState(skillName string, isEnabled bool) error {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	found := false
	for i := range sm.skills {
		if sm.skills[i].Name == skillName {
			sm.skills[i].IsEnabled = boolPtr(isEnabled)
			found = true
			break
		}
	}
	if !found {
		return fmt.Errorf("技能不存在: %s", skillName)
	}

	// 更新禁用列表
	if isEnabled {
		for i, name := range sm.disabledSkills {
			if name == skillName {
				sm.disabledSkills = append(sm.disabledSkills[:i], sm.disabledSkills[i+1:]...)
				break
			}
		}
	} else {
		has := false
		for _, name := range sm.disabledSkills {
			if name == skillName {
				has = true
				break
			}
		}
		if !has {
			sm.disabledSkills = append(sm.disabledSkills, skillName)
		}
	}

	// 更新配置文件
	sm.saveDisabledSkills()

	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("技能 %s 已被%s", skillName, map[bool]string{true: "启用", false: "禁用"}[isEnabled]))
	}

	return nil
}

// saveDisabledSkills 保存禁用的技能列表到配置文件
func (sm *SkillManager) saveDisabledSkills() {
	skillsDir := filepath.Join(sm.config.GetRootDir(), "skills")
	skillsJsonPath := filepath.Join(skillsDir, "skills.json")

	cfg := skillsConfig{DisabledSkills: sm.disabledSkills}
	data, _ := json.MarshalIndent(cfg, "", "  ")
	os.WriteFile(skillsJsonPath, data, 0644)
}

// GetSkillsForAgent 获取智能体的技能
func (sm *SkillManager) GetSkillsForAgent(agent messages.Agent) []messages.Skill {
	// 如果允许调用所有技能，返回所有启用的技能
	if agent.AllowAllSkills != nil && *agent.AllowAllSkills {
		return sm.GetEnabledSkills()
	}

	// 如果没有配置技能列表，返回空数组
	if len(agent.Skills) == 0 {
		return []messages.Skill{}
	}

	var result []messages.Skill
	for _, skillName := range agent.Skills {
		skill, err := sm.GetSkill(skillName)
		if err != nil {
			continue
		}
		result = append(result, *skill)
	}

	return result
}

// AddByDir 从目录添加技能
func (sm *SkillManager) AddByDir(dir string) error {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	skillName := filepath.Base(dir)

	// 检查是否存在同名技能
	for _, s := range sm.skills {
		if s.Name == skillName {
			return fmt.Errorf("技能 %s 已存在", skillName)
		}
	}

	// 目标目录
	skillsDir := filepath.Join(sm.config.GetRootDir(), "skills")
	targetDir := filepath.Join(skillsDir, skillName)

	// 复制目录
	if err := copyDirectory(dir, targetDir); err != nil {
		return err
	}

	// 加载技能到内存
	skill, err := LoadSkill(targetDir)
	if err != nil {
		return err
	}
	sm.skills = append(sm.skills, skill)

	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("技能已从目录添加: %s", skillName))
	}

	return nil
}
