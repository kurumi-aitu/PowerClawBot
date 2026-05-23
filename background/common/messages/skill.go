package messages

// Skill 技能
type Skill struct {
	// 技能是否启用 (如果为空则默认启用)
	IsEnabled bool `json:"isEnabled,omitempty"`
	// 是否全局技能
	Global bool `json:"global"`
	// 技能名称
	Name string `json:"name"`
	// 技能描述
	Describe string `json:"describe"`
	// 技能提示词
	Prompt string `json:"prompt"`
	// 技能根目录
	RootDir string `json:"rootDir"`
	// 技能文件名
	SkillFileName string `json:"skillFileName"`
}
