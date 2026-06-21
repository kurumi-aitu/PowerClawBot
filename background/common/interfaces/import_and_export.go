package interfaces

// ImportProgressCallback 导入进度回调函数
type ImportProgressCallback func(progress ImportProgress)

// ImportProgress 导入进度信息
type ImportProgress struct {
	// 当前步骤: extracting | importing_mcps | importing_skills | importing_agents | done | error
	Step string `json:"step"`
	// 当前进度
	Current int `json:"current"`
	// 总数
	Total int `json:"total"`
	// 进度消息
	Message string `json:"message"`
	// 百分比 0-100
	Percent float64 `json:"percent"`
}

// ExportResult 导出结果
type ExportResult struct {
	// 生成的 ZIP 文件路径
	ZipPath string `json:"zipPath"`
	// 文件大小（字节）
	Size int64 `json:"size"`
}

// ImportResult 导入结果
type ImportResult struct {
	// 导入的智能体名称列表
	ImportedAgents []string `json:"importedAgents"`
	// 导入的技能名称列表
	ImportedSkills []string `json:"importedSkills"`
	// 导入的 MCP 服务名称列表
	ImportedMcps []string `json:"importedMcps"`
	// 跳过的资源名称列表
	SkippedItems []string `json:"skippedItems"`
}

// ConflictReport 冲突报告
type ConflictReport struct {
	// 是否存在冲突
	HasConflict bool `json:"hasConflict"`
	// 智能体冲突列表
	AgentConflicts []ResourceConflict `json:"agentConflicts"`
	// 技能冲突列表
	SkillConflicts []ResourceConflict `json:"skillConflicts"`
	// MCP 服务冲突列表
	McpConflicts []ResourceConflict `json:"mcpConflicts"`
}

// ResourceConflict 资源冲突信息
type ResourceConflict struct {
	// 资源名称
	Name string `json:"name"`
	// 资源类型: agent | skill | mcp
	Type string `json:"type"`
	// 是否已存在
	Exists bool `json:"exists"`
}

// IImportAndExportService 导入导出服务接口
type IImportAndExportService interface {
	// ExportAgent 导出单个智能体（含关联资源）
	ExportAgent(agentName string) (*ExportResult, error)

	// ExportGroup 导出智能体组（含组内所有智能体及关联资源）
	ExportGroup(groupName string) (*ExportResult, error)

	// CheckConflicts 检查导入冲突
	CheckConflicts(zipPath string) (*ConflictReport, error)

	// Import 执行导入，通过回调函数通知进度
	// callback: 进度回调函数，可为 nil（不通知进度）
	Import(zipPath string, overwrite bool, callback ImportProgressCallback) (*ImportResult, error)
}
