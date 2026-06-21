package import_and_export

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"time"
)

// ExportService 导出服务实现
type ExportService struct {
	config       interfaces.IPowerClawConfig
	logger       interfaces.ILogger
	agentManager interfaces.IAgentManager
	skillManager interfaces.ISkillManager
	toolManager  interfaces.IToolsManager
}

// NewExportService 创建导出服务实例
func NewExportService(
	config interfaces.IPowerClawConfig,
	logger interfaces.ILogger,
	agentManager interfaces.IAgentManager,
	skillManager interfaces.ISkillManager,
	toolManager interfaces.IToolsManager,
) *ExportService {
	return &ExportService{
		config:       config,
		logger:       logger,
		agentManager: agentManager,
		skillManager: skillManager,
		toolManager:  toolManager,
	}
}

// ExportAgent 导出单个智能体（含关联资源）
func (s *ExportService) ExportAgent(agentName string) (*interfaces.ExportResult, error) {
	// 获取智能体
	agent := s.agentManager.GetAgent(agentName)
	if agent == nil {
		return nil, fmt.Errorf("智能体 %s 不存在", agentName)
	}

	// 创建临时导出目录
	exportId := fmt.Sprintf("agent_%s_%d", agentName, time.Now().UnixMilli())
	tempDir := filepath.Join(s.config.GetRootDir(), ".tmp", "exports", exportId)
	if err := os.MkdirAll(tempDir, 0755); err != nil {
		return nil, fmt.Errorf("创建临时目录失败: %w", err)
	}
	defer os.RemoveAll(tempDir)

	// 构建导出包
	if err := s.buildExportPackage(tempDir, []*messages.Agent{agent}); err != nil {
		return nil, fmt.Errorf("构建导出包失败: %w", err)
	}

	// 打包 ZIP
	zipPath := filepath.Join(s.config.GetRootDir(), ".tmp", "exports", fmt.Sprintf("导出%s.zip", SanitizeFileName(agentName)))
	if err := createZipArchive(tempDir, zipPath); err != nil {
		return nil, fmt.Errorf("创建压缩包失败: %w", err)
	}

	// 获取文件大小
	info, err := os.Stat(zipPath)
	if err != nil {
		return nil, fmt.Errorf("获取文件信息失败: %w", err)
	}

	s.logInfo(fmt.Sprintf("智能体 %s 导出成功: %s", agentName, zipPath))

	return &interfaces.ExportResult{
		ZipPath: zipPath,
		Size:    info.Size(),
	}, nil
}

// ExportGroup 导出智能体组（含组内所有智能体及关联资源）
func (s *ExportService) ExportGroup(groupName string) (*interfaces.ExportResult, error) {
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
		return nil, fmt.Errorf("组 %s 不存在", groupName)
	}

	// 收集组内所有智能体（确保入口智能体也被包含）
	var agents []*messages.Agent
	collected := make(map[string]bool)

	// 先添加入口智能体（如果不在 Members 中）
	if group.EntryAgent != "" {
		entryAgent := s.agentManager.GetAgent(group.EntryAgent)
		if entryAgent != nil {
			agents = append(agents, entryAgent)
			collected[group.EntryAgent] = true
		} else {
			s.logWarn(fmt.Sprintf("入口智能体 %s 不存在", group.EntryAgent))
		}
	}

	// 添加 Members 中的智能体
	for _, agentName := range group.Members {
		if collected[agentName] {
			continue // 已经添加过
		}
		agent := s.agentManager.GetAgent(agentName)
		if agent == nil {
			s.logWarn(fmt.Sprintf("智能体 %s 不存在，跳过", agentName))
			continue
		}
		agents = append(agents, agent)
		collected[agentName] = true
	}

	if len(agents) == 0 {
		return nil, fmt.Errorf("组 %s 中没有有效的智能体", groupName)
	}

	// 创建临时导出目录
	exportId := fmt.Sprintf("group_%s_%d", groupName, time.Now().UnixMilli())
	tempDir := filepath.Join(s.config.GetRootDir(), ".tmp", "exports", exportId)
	if err := os.MkdirAll(tempDir, 0755); err != nil {
		return nil, fmt.Errorf("创建临时目录失败: %w", err)
	}
	defer os.RemoveAll(tempDir)

	// 构建导出包
	if err := s.buildExportPackage(tempDir, agents); err != nil {
		return nil, fmt.Errorf("构建导出包失败: %w", err)
	}

	// 打包 ZIP
	zipPath := filepath.Join(s.config.GetRootDir(), ".tmp", "exports", fmt.Sprintf("导出%s.zip", SanitizeFileName(groupName)))
	if err := createZipArchive(tempDir, zipPath); err != nil {
		return nil, fmt.Errorf("创建压缩包失败: %w", err)
	}

	// 获取文件大小
	info, err := os.Stat(zipPath)
	if err != nil {
		return nil, fmt.Errorf("获取文件信息失败: %w", err)
	}

	s.logInfo(fmt.Sprintf("组 %s 导出成功: %s", groupName, zipPath))

	return &interfaces.ExportResult{
		ZipPath: zipPath,
		Size:    info.Size(),
	}, nil
}

// buildExportPackage 构建导出包
func (s *ExportService) buildExportPackage(tempDir string, agents []*messages.Agent) error {
	// 收集所有需要导出的资源（去重）
	allAgents := s.collectAgents(agents)
	allSkills := s.collectSkills(allAgents)
	allMcps := s.collectMcps(allAgents)

	// 生成 agents/ 目录
	if err := s.writeAgents(tempDir, allAgents); err != nil {
		return fmt.Errorf("写入智能体失败: %w", err)
	}

	// 生成 skills/ 目录
	if err := s.writeSkills(tempDir, allSkills); err != nil {
		return fmt.Errorf("写入技能失败: %w", err)
	}

	// 生成 mcps/ 目录
	if err := s.writeMcps(tempDir, allMcps); err != nil {
		return fmt.Errorf("写入 MCP 服务失败: %w", err)
	}

	// 生成 manifest.json
	if err := s.writeManifest(tempDir, allAgents, allSkills, allMcps); err != nil {
		return fmt.Errorf("写入清单失败: %w", err)
	}

	return nil
}

// collectAgents 收集智能体（含递归子智能体）
func (s *ExportService) collectAgents(agents []*messages.Agent) []*messages.Agent {
	result := make([]*messages.Agent, 0)
	visited := make(map[string]bool)

	var collect func(agent *messages.Agent)
	collect = func(agent *messages.Agent) {
		if agent == nil || visited[agent.Name] {
			return
		}
		visited[agent.Name] = true
		result = append(result, agent)

		// 递归收集子智能体
		for _, subAgentName := range agent.SubAgents {
			subAgent := s.agentManager.GetAgent(subAgentName)
			collect(subAgent)
		}
	}

	for _, agent := range agents {
		collect(agent)
	}

	return result
}

// collectSkills 收集所有关联技能
func (s *ExportService) collectSkills(agents []*messages.Agent) []*messages.Skill {
	skillNames := make(map[string]bool)

	// 从智能体中收集技能名称
	for _, agent := range agents {
		if agent.AllowAllSkills {
			// 如果允许所有技能，则导出所有技能
			allSkills := s.skillManager.GetEnabledSkills()
			for _, skill := range allSkills {
				skillNames[skill.Name] = true
			}
			break
		}
		for _, skillName := range agent.Skills {
			skillNames[skillName] = true
		}
	}

	// 获取技能对象
	var result []*messages.Skill
	for skillName := range skillNames {
		skill, err := s.skillManager.GetSkill(skillName)
		if err != nil {
			s.logWarn(fmt.Sprintf("获取技能 %s 失败: %v", skillName, err))
			continue
		}
		if skill != nil {
			result = append(result, skill)
		}
	}

	return result
}

// collectMcps 收集所有关联 MCP 服务
func (s *ExportService) collectMcps(agents []*messages.Agent) []*interfaces.MCPClientConfig {
	mcpNames := make(map[string]bool)

	// 从智能体中收集 MCP 服务名称
	for _, agent := range agents {
		if agent.AllowAllTools {
			// 如果允许所有工具，则导出所有 MCP 服务
			allServices, err := s.toolManager.GetAllMcpServices()
			if err == nil {
				for _, svc := range allServices {
					mcpNames[svc.Name] = true
				}
			}
			break
		}
		// 智能体的 Tools 字段可能包含 MCP 工具名称
		// 需要从工具管理器中查找对应的 MCP 服务
		for _, toolName := range agent.Tools {
			// 检查是否是 MCP 工具
			mcpName := s.findMcpByTool(toolName)
			if mcpName != "" {
				mcpNames[mcpName] = true
			}
		}
	}

	// 获取 MCP 服务配置
	var result []*interfaces.MCPClientConfig
	for mcpName := range mcpNames {
		mcpConfig := s.getMcpConfig(mcpName)
		if mcpConfig != nil {
			result = append(result, mcpConfig)
		}
	}

	return result
}

// findMcpByTool 根据工具名称查找所属的 MCP 服务名称
func (s *ExportService) findMcpByTool(toolName string) string {
	mcpLibs := s.toolManager.GetMcpToolsLibrarys()
	for _, lib := range mcpLibs {
		for _, tool := range lib.GetTools() {
			if tool.Name == toolName {
				return lib.GetName()
			}
		}
	}
	return ""
}

// getMcpConfig 获取 MCP 服务配置
func (s *ExportService) getMcpConfig(mcpName string) *interfaces.MCPClientConfig {
	mcpLibs := s.toolManager.GetMcpToolsLibrarys()
	for _, lib := range mcpLibs {
		if lib.GetName() == mcpName {
			config := lib.GetConfig()
			return &config
		}
	}
	return nil
}

// writeAgents 写入智能体文件和索引
func (s *ExportService) writeAgents(tempDir string, agents []*messages.Agent) error {
	agentsDir := filepath.Join(tempDir, "agents")
	if err := os.MkdirAll(agentsDir, 0755); err != nil {
		return err
	}

	index := AgentIndex{
		Type:  "agents",
		Items: make([]AgentIndexItem, 0, len(agents)),
	}

	for _, agent := range agents {
		// 跳过临时生成的假智能体
		if agent.IsFake {
			continue
		}

		// 构建智能体导出数据（排除不需要的字段）
		agentData := map[string]interface{}{
			"name":                agent.Name,
			"describe":            agent.Describe,
			"systemPrompt":        agent.SystemPrompt,
			"isEnabled":           agent.IsEnabled,
			"temperature":         agent.Temperature,
			"allowAllAgents":      agent.AllowAllAgents,
			"allowAllTools":       agent.AllowAllTools,
			"allowAllSkills":      agent.AllowAllSkills,
			"isEnableLoadAgentDoc": agent.IsEnableLoadAgentDoc,
		}

		// 添加依赖引用
		if len(agent.Skills) > 0 {
			agentData["skills"] = agent.Skills
		}
		if len(agent.Tools) > 0 {
			agentData["tools"] = agent.Tools
		}
		if len(agent.Models) > 0 {
			agentData["models"] = agent.Models
		}
		if len(agent.SubAgents) > 0 {
			agentData["subAgents"] = agent.SubAgents
		}

		// 写入智能体文件
		agentFile := fmt.Sprintf("%s.json", agent.Name)
		agentPath := filepath.Join(agentsDir, agentFile)
		if err := writeJsonFile(agentPath, agentData); err != nil {
			s.logWarn(fmt.Sprintf("写入智能体 %s 失败: %v", agent.Name, err))
			continue
		}

		// 计算语义签名
		signature := CalculateSemanticSignature(agent.Name, agentData)

		// 构建依赖列表
		deps := AgentDependencies{}
		if len(agent.Skills) > 0 {
			deps.Skills = agent.Skills
		}
		if len(agent.SubAgents) > 0 {
			deps.SubAgents = agent.SubAgents
		}

		// 收集 MCP 依赖
		mcpNames := make(map[string]bool)
		for _, toolName := range agent.Tools {
			mcpName := s.findMcpByTool(toolName)
			if mcpName != "" {
				mcpNames[mcpName] = true
			}
		}
		for mcpName := range mcpNames {
			deps.Mcps = append(deps.Mcps, mcpName)
		}

		index.Items = append(index.Items, AgentIndexItem{
			Name:              agent.Name,
			SemanticSignature: signature,
			File:              fmt.Sprintf("agents/%s", agentFile),
			Dependencies:      deps,
		})
	}

	// 写入索引文件
	indexPath := filepath.Join(agentsDir, "_index.json")
	return writeJsonFile(indexPath, index)
}

// writeSkills 写入技能目录和索引
func (s *ExportService) writeSkills(tempDir string, skills []*messages.Skill) error {
	skillsDir := filepath.Join(tempDir, "skills")
	if err := os.MkdirAll(skillsDir, 0755); err != nil {
		return err
	}

	index := SkillIndex{
		Type:  "skills",
		Items: make([]SkillIndexItem, 0, len(skills)),
	}

	for _, skill := range skills {
		// 技能目录源路径
		sourceDir := skill.RootDir
		if sourceDir == "" {
			sourceDir = filepath.Join(s.config.GetRootDir(), "skills", skill.Name)
		}

		// 检查源目录是否存在
		if _, err := os.Stat(sourceDir); os.IsNotExist(err) {
			s.logWarn(fmt.Sprintf("技能目录 %s 不存在，跳过", sourceDir))
			continue
		}

		// 复制技能目录
		targetDir := filepath.Join(skillsDir, skill.Name)
		if err := CopyDirectory(sourceDir, targetDir); err != nil {
			s.logWarn(fmt.Sprintf("复制技能 %s 失败: %v", skill.Name, err))
			continue
		}

		// 计算目录校验和
		checksum, _ := CalculateDirChecksum(targetDir)

		index.Items = append(index.Items, SkillIndexItem{
			Name:              skill.Name,
			SemanticSignature: checksum,
			Dir:               fmt.Sprintf("skills/%s", skill.Name),
		})
	}

	// 写入索引文件
	indexPath := filepath.Join(skillsDir, "_index.json")
	return writeJsonFile(indexPath, index)
}

// writeMcps 写入 MCP 服务配置和索引
func (s *ExportService) writeMcps(tempDir string, mcps []*interfaces.MCPClientConfig) error {
	mcpsDir := filepath.Join(tempDir, "mcps")
	if err := os.MkdirAll(mcpsDir, 0755); err != nil {
		return err
	}

	index := McpIndex{
		Type:  "mcps",
		Items: make([]McpIndexItem, 0, len(mcps)),
	}

	for _, mcp := range mcps {
		// 写入 MCP 配置文件
		mcpFile := fmt.Sprintf("%s.json", mcp.Name)
		mcpPath := filepath.Join(mcpsDir, mcpFile)
		if err := writeJsonFile(mcpPath, mcp); err != nil {
			s.logWarn(fmt.Sprintf("写入 MCP 服务 %s 失败: %v", mcp.Name, err))
			continue
		}

		// 计算语义签名
		signature := CalculateSemanticSignature(mcp.Name, mcp)

		index.Items = append(index.Items, McpIndexItem{
			Name:              mcp.Name,
			ID:                mcp.ID,
			SemanticSignature: signature,
			File:              fmt.Sprintf("mcps/%s", mcpFile),
		})
	}

	// 写入索引文件
	indexPath := filepath.Join(mcpsDir, "_index.json")
	return writeJsonFile(indexPath, index)
}

// writeManifest 写入导出清单
func (s *ExportService) writeManifest(tempDir string, agents []*messages.Agent, skills []*messages.Skill, mcps []*interfaces.MCPClientConfig) error {
	manifest := ExportManifest{
		Version:        "1.0",
		CreatedAt:      time.Now().Format(time.RFC3339),
		SourceInstance: getHostName(),
		ExportConfig: ExportConfig{
			ConflictStrategy: "rename",
		},
		Resources: map[string]ResourceInfo{
			"agents": {Count: len(agents)},
			"skills": {Count: len(skills)},
			"mcps":   {Count: len(mcps)},
		},
	}

	// 计算各目录校验和
	agentsChecksum, _ := CalculateDirChecksum(filepath.Join(tempDir, "agents"))
	manifest.Resources["agents"] = ResourceInfo{Count: len(agents), Checksum: agentsChecksum}

	skillsChecksum, _ := CalculateDirChecksum(filepath.Join(tempDir, "skills"))
	manifest.Resources["skills"] = ResourceInfo{Count: len(skills), Checksum: skillsChecksum}

	mcpsChecksum, _ := CalculateDirChecksum(filepath.Join(tempDir, "mcps"))
	manifest.Resources["mcps"] = ResourceInfo{Count: len(mcps), Checksum: mcpsChecksum}

	// 写入清单文件
	manifestPath := filepath.Join(tempDir, "manifest.json")
	return writeJsonFile(manifestPath, manifest)
}

// writeJsonFile 写入 JSON 文件
func writeJsonFile(filePath string, data interface{}) error {
	jsonData, err := json.MarshalIndent(data, "", "  ")
	if err != nil {
		return fmt.Errorf("序列化 JSON 失败: %w", err)
	}

	return os.WriteFile(filePath, jsonData, 0644)
}

// createZipArchive 创建 ZIP 压缩包
func createZipArchive(sourceDir, outputPath string) error {
	// 确保输出目录存在
	outputDir := filepath.Dir(outputPath)
	if err := os.MkdirAll(outputDir, 0755); err != nil {
		return err
	}

	// 使用 gateway/utils 中的工具函数
	// 这里重新实现一份，避免循环依赖
	return createZipFromDir(sourceDir, outputPath)
}

// logInfo 记录信息日志
func (s *ExportService) logInfo(msg string) {
	if s.logger != nil {
		s.logger.Info("[ImportAndExport] " + msg)
	}
}

// logWarn 记录警告日志
func (s *ExportService) logWarn(msg string) {
	if s.logger != nil {
		s.logger.Warn("[ImportAndExport] " + msg)
	}
}
