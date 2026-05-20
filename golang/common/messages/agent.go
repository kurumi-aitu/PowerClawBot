package messages

// Agent 智能体
type Agent struct {
	// 是否是临时生成的假智能体，非用户创建
	IsFake bool `json:"isFake,omitempty"`
	// 代理是否启用 (如果为空则默认启用)
	IsEnabled *bool `json:"isEnabled,omitempty"`
	// 代理图标
	Icon string `json:"icon,omitempty"`
	// 代理名称
	Name string `json:"name"`
	// 代理描述
	Describe string `json:"describe"`
	// 代理系统提示
	SystemPrompt string `json:"systemPrompt"`
	// 代理工具名称列表
	Tools []string `json:"tools,omitempty"`
	// 代理技能
	Skills []string `json:"skills,omitempty"`
	// 代理模型
	Models []string `json:"models,omitempty"`
	// 代理子代理名称
	SubAgents []string `json:"subAgents,omitempty"`
	// 代理温度
	Temperature *float64 `json:"temperature,omitempty"`
	// 是否允许调用所有子智能体（默认 false）
	AllowAllAgents *bool `json:"allowAllAgents,omitempty"`
	// 是否允许调用所有工具（默认 true）
	AllowAllTools *bool `json:"allowAllTools,omitempty"`
	// 是否允许调用所有技能（默认 true）
	AllowAllSkills *bool `json:"allowAllSkills,omitempty"`
	// 代理允许访问的知识库ID列表
	KnowledgeIds []string `json:"knowledgeIds,omitempty"`
}

// AgentGroup 智能体组数据结构
type AgentGroup struct {
	// 组名称
	Name string `json:"name"`
	// 成员智能体名称列表
	Members []string `json:"members"`
	// 入口智能体名称
	EntryAgent string `json:"entryAgent"`
	// 小组能力介绍
	Describe string `json:"describe,omitempty"`
}
