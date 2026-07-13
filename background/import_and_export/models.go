package import_and_export

// ExportManifest 导出清单（manifest.json）
type ExportManifest struct {
	// 格式版本号
	Version string `json:"version"`
	// 导出时间
	CreatedAt string `json:"createdAt"`
	// 来源实例标识
	SourceInstance string `json:"sourceInstance"`
	// 导出配置
	ExportConfig ExportConfig `json:"exportConfig"`
	// 资源统计信息
	Resources map[string]ResourceInfo `json:"resources"`
}

// ExportConfig 导出配置
type ExportConfig struct {
	// 默认冲突策略: skip | overwrite | rename
	ConflictStrategy string `json:"conflictStrategy"`
}

// ResourceInfo 资源统计信息
type ResourceInfo struct {
	// 资源数量
	Count int `json:"count"`
	// 校验和
	Checksum string `json:"checksum"`
}

// AgentIndex 智能体索引（agents/_index.json）
type AgentIndex struct {
	// 资源类型
	Type string `json:"type"`
	// 索引项列表
	Items []AgentIndexItem `json:"items"`
}

// AgentIndexItem 智能体索引项
type AgentIndexItem struct {
	// 智能体名称（唯一标识）
	Name string `json:"name"`
	// 语义签名（用于去重）
	SemanticSignature string `json:"semanticSignature"`
	// 文件路径
	File string `json:"file"`
	// 依赖关系
	Dependencies AgentDependencies `json:"dependencies"`
}

// AgentDependencies 智能体依赖
type AgentDependencies struct {
	// 技能名称列表
	Skills []string `json:"skills,omitempty"`
	// MCP 服务名称列表
	Mcps []string `json:"mcps,omitempty"`
	// 子智能体名称列表
	SubAgents []string `json:"subAgents,omitempty"`
}

// SkillIndex 技能索引（skills/_index.json）
type SkillIndex struct {
	// 资源类型
	Type string `json:"type"`
	// 索引项列表
	Items []SkillIndexItem `json:"items"`
}

// SkillIndexItem 技能索引项
type SkillIndexItem struct {
	// 技能名称（唯一标识）
	Name string `json:"name"`
	// 语义签名（用于去重）
	SemanticSignature string `json:"semanticSignature"`
	// 技能目录路径
	Dir string `json:"dir"`
}

// McpIndex MCP 服务索引（mcps/_index.json）
type McpIndex struct {
	// 资源类型
	Type string `json:"type"`
	// 索引项列表
	Items []McpIndexItem `json:"items"`
}

// McpIndexItem MCP 服务索引项
type McpIndexItem struct {
	// MCP 服务名称
	Name string `json:"name"`
	// MCP 服务 ID
	ID string `json:"id"`
	// 语义签名（用于去重）
	SemanticSignature string `json:"semanticSignature"`
	// 文件路径
	File string `json:"file"`
}
