package interfaces

import "power-claw-bot/common/messages"

// ISkillLoader 技能资源加载器接口
type ISkillLoader interface {
	// LoadResource 加载技能资源文件
	LoadResource(path string) (string, error)

	// LoadScript 加载技能脚本文件
	LoadScript(path string) (string, error)

	// LoadData 加载技能数据文件
	LoadData(path string) (string, error)
}

// ISkillManager 技能管理器接口
type ISkillManager interface {
	// GetSkills 获取已加载的技能
	GetSkills() []messages.Skill

	// LoadSkillsToMemory 加载技能到内存
	LoadSkillsToMemory() error

	// GetSkill 加载技能
	GetSkill(skillName string) (*messages.Skill, error)

	// CreateSkill 创建技能
	CreateSkill(skill messages.Skill) (*messages.Skill, error)

	// DeleteSkill 删除技能
	DeleteSkill(skillName string) error

	// UpdateSkill 更新技能
	UpdateSkill(skill messages.Skill) (*messages.Skill, error)

	// GetEnabledSkills 获取所有启用的技能
	GetEnabledSkills() []messages.Skill

	// DisableSkill 禁用技能
	DisableSkill(skillName string) error

	// EnableSkill 启用技能
	EnableSkill(skillName string) error

	// GetSkillsForAgent 获取智能体技能
	GetSkillsForAgent(agent messages.Agent) []messages.Skill

	// AddByDir 从目录添加技能
	AddByDir(dir string) error
}
