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

// ImportService 导入服务实现
type ImportService struct {
	config       interfaces.IPowerClawConfig
	logger       interfaces.ILogger
	agentManager interfaces.IAgentManager
	skillManager interfaces.ISkillManager
	toolManager  interfaces.IToolsManager
}

// NewImportService 创建导入服务实例
func NewImportService(
	config interfaces.IPowerClawConfig,
	logger interfaces.ILogger,
	agentManager interfaces.IAgentManager,
	skillManager interfaces.ISkillManager,
	toolManager interfaces.IToolsManager,
) *ImportService {
	return &ImportService{
		config:       config,
		logger:       logger,
		agentManager: agentManager,
		skillManager: skillManager,
		toolManager:  toolManager,
	}
}

// CheckConflicts 检查导入冲突（解压后检查）
func (s *ImportService) CheckConflicts(zipPath string) (*interfaces.ConflictReport, error) {
	// 解压到临时目录
	tempDir := filepath.Join(s.config.GetRootDir(), ".tmp", "imports", fmt.Sprintf("check_%d", time.Now().UnixMilli()))
	if err := extractZipArchive(zipPath, tempDir); err != nil {
		return nil, fmt.Errorf("解压失败: %w", err)
	}
	defer os.RemoveAll(tempDir)

	return s.checkConflictsInDir(tempDir)
}

// checkConflictsInDir 在已解压的目录中检查冲突
func (s *ImportService) checkConflictsInDir(tempDir string) (*interfaces.ConflictReport, error) {
	// 读取 manifest.json
	manifestPath := filepath.Join(tempDir, "manifest.json")
	manifest, err := readManifest(manifestPath)
	if err != nil {
		return nil, fmt.Errorf("读取清单失败: %w", err)
	}

	report := &interfaces.ConflictReport{
		HasConflict:    false,
		AgentConflicts: make([]interfaces.ResourceConflict, 0),
		SkillConflicts: make([]interfaces.ResourceConflict, 0),
		McpConflicts:   make([]interfaces.ResourceConflict, 0),
	}

	// 检查智能体冲突
	if _, ok := manifest.Resources["agents"]; ok {
		agentsIndex, err := readAgentIndex(filepath.Join(tempDir, "agents", "_index.json"))
		if err == nil {
			for _, item := range agentsIndex.Items {
				existing := s.agentManager.GetAgent(item.Name)
				conflict := interfaces.ResourceConflict{
					Name:   item.Name,
					Type:   "agent",
					Exists: existing != nil,
				}
				report.AgentConflicts = append(report.AgentConflicts, conflict)
				if existing != nil {
					report.HasConflict = true
				}
			}
		}
	}

	// 检查技能冲突
	if _, ok := manifest.Resources["skills"]; ok {
		skillsIndex, err := readSkillIndex(filepath.Join(tempDir, "skills", "_index.json"))
		if err == nil {
			for _, item := range skillsIndex.Items {
				_, err := s.skillManager.GetSkill(item.Name)
				conflict := interfaces.ResourceConflict{
					Name:   item.Name,
					Type:   "skill",
					Exists: err == nil,
				}
				report.SkillConflicts = append(report.SkillConflicts, conflict)
				if err == nil {
					report.HasConflict = true
				}
			}
		}
	}

	// 检查 MCP 服务冲突
	if _, ok := manifest.Resources["mcps"]; ok {
		mcpsIndex, err := readMcpIndex(filepath.Join(tempDir, "mcps", "_index.json"))
		if err == nil {
			existingServices, _ := s.toolManager.GetAllMcpServices()
			existingMap := make(map[string]bool)
			for _, svc := range existingServices {
				existingMap[svc.Name] = true
			}

			for _, item := range mcpsIndex.Items {
				conflict := interfaces.ResourceConflict{
					Name:   item.Name,
					Type:   "mcp",
					Exists: existingMap[item.Name],
				}
				report.McpConflicts = append(report.McpConflicts, conflict)
				if existingMap[item.Name] {
					report.HasConflict = true
				}
			}
		}
	}

	return report, nil
}

// Import 执行导入
func (s *ImportService) Import(zipPath string, overwrite bool, callback interfaces.ImportProgressCallback) (*interfaces.ImportResult, error) {
	result := &interfaces.ImportResult{
		ImportedAgents: make([]string, 0),
		ImportedSkills: make([]string, 0),
		ImportedMcps:   make([]string, 0),
		SkippedItems:   make([]string, 0),
	}

	// 解压到临时目录
	tempDir := filepath.Join(s.config.GetRootDir(), ".tmp", "imports", fmt.Sprintf("import_%d", time.Now().UnixMilli()))
	if err := extractZipArchive(zipPath, tempDir); err != nil {
		return nil, fmt.Errorf("解压失败: %w", err)
	}
	// 临时文件保留用于调试，正式发布时恢复此行
	defer os.RemoveAll(tempDir)
	s.logInfo(fmt.Sprintf("临时文件保留在: %s", tempDir))

	// 通知进度：解压完成
	s.notifyProgress(callback, interfaces.ImportProgress{
		Step:    "extracting",
		Current: 0,
		Total:   0,
		Message: "解压完成，开始导入",
		Percent: 10,
	})

	// 读取 manifest.json
	manifestPath := filepath.Join(tempDir, "manifest.json")
	manifest, err := readManifest(manifestPath)
	if err != nil {
		return nil, fmt.Errorf("读取清单失败: %w", err)
	}

	// 如果不覆盖，在已解压的目录中检查冲突（避免重复解压）
	if !overwrite {
		report, err := s.checkConflictsInDir(tempDir)
		if err != nil {
			return nil, fmt.Errorf("检查冲突失败: %w", err)
		}
		if report.HasConflict {
			return nil, fmt.Errorf("导入冲突，请选择是否覆盖")
		}
	}

	// 按顺序导入：mcps → skills → agents
	// 关键资源（索引）读取失败时回滚已导入的资源，单个资源导入失败仅跳过
	totalSteps := 3
	currentStep := 0

	// 导入 MCP 服务
	if _, ok := manifest.Resources["mcps"]; ok {
		currentStep++
		s.notifyProgress(callback, interfaces.ImportProgress{
			Step:    "importing_mcps",
			Current: currentStep,
			Total:   totalSteps,
			Message: "正在导入 MCP 服务...",
			Percent: 30,
		})

		mcpsIndex, err := readMcpIndex(filepath.Join(tempDir, "mcps", "_index.json"))
		if err != nil {
			return nil, fmt.Errorf("读取 MCP 索引失败: %w", err)
		}
		for i, item := range mcpsIndex.Items {
			mcpPath := filepath.Join(tempDir, item.File)
			if err := s.importMcp(mcpPath, overwrite); err != nil {
				s.logWarn(fmt.Sprintf("导入 MCP 服务 %s 失败: %v", item.Name, err))
				result.SkippedItems = append(result.SkippedItems, item.Name)
			} else {
				result.ImportedMcps = append(result.ImportedMcps, item.Name)
			}

			// 通知进度
			s.notifyProgress(callback, interfaces.ImportProgress{
				Step:    "importing_mcps",
				Current: currentStep,
				Total:   totalSteps,
				Message: fmt.Sprintf("正在导入 MCP 服务 (%d/%d): %s", i+1, len(mcpsIndex.Items), item.Name),
				Percent: 30 + float64(i+1)/float64(len(mcpsIndex.Items))*10,
			})
		}
	}

	// 导入技能
	if _, ok := manifest.Resources["skills"]; ok {
		currentStep++
		s.notifyProgress(callback, interfaces.ImportProgress{
			Step:    "importing_skills",
			Current: currentStep,
			Total:   totalSteps,
			Message: "正在导入技能...",
			Percent: 50,
		})

		skillsIndex, err := readSkillIndex(filepath.Join(tempDir, "skills", "_index.json"))
		if err != nil {
			// 技能索引读取失败，回滚已导入的 MCP
			s.rollbackImport(result)
			return nil, fmt.Errorf("读取技能索引失败，已回滚: %w", err)
		}
		for i, item := range skillsIndex.Items {
			skillDir := filepath.Join(tempDir, item.Dir)
			if err := s.importSkill(skillDir, overwrite); err != nil {
				s.logWarn(fmt.Sprintf("导入技能 %s 失败: %v", item.Name, err))
				result.SkippedItems = append(result.SkippedItems, item.Name)
			} else {
				result.ImportedSkills = append(result.ImportedSkills, item.Name)
			}

			// 通知进度
			s.notifyProgress(callback, interfaces.ImportProgress{
				Step:    "importing_skills",
				Current: currentStep,
				Total:   totalSteps,
				Message: fmt.Sprintf("正在导入技能 (%d/%d): %s", i+1, len(skillsIndex.Items), item.Name),
				Percent: 50 + float64(i+1)/float64(len(skillsIndex.Items))*20,
			})
		}
	}

	// 导入智能体
	if _, ok := manifest.Resources["agents"]; ok {
		currentStep++
		s.notifyProgress(callback, interfaces.ImportProgress{
			Step:    "importing_agents",
			Current: currentStep,
			Total:   totalSteps,
			Message: "正在导入智能体...",
			Percent: 75,
		})

		agentsIndex, err := readAgentIndex(filepath.Join(tempDir, "agents", "_index.json"))
		if err != nil {
			// 智能体索引读取失败，回滚已导入的 MCP 和技能
			s.rollbackImport(result)
			return nil, fmt.Errorf("读取智能体索引失败，已回滚: %w", err)
		}
		for i, item := range agentsIndex.Items {
			agentPath := filepath.Join(tempDir, item.File)
			if err := s.importAgent(agentPath, overwrite); err != nil {
				s.logWarn(fmt.Sprintf("导入智能体 %s 失败: %v", item.Name, err))
				result.SkippedItems = append(result.SkippedItems, item.Name)
			} else {
				result.ImportedAgents = append(result.ImportedAgents, item.Name)
			}

			// 通知进度
			s.notifyProgress(callback, interfaces.ImportProgress{
				Step:    "importing_agents",
				Current: currentStep,
				Total:   totalSteps,
				Message: fmt.Sprintf("正在导入智能体 (%d/%d): %s", i+1, len(agentsIndex.Items), item.Name),
				Percent: 75 + float64(i+1)/float64(len(agentsIndex.Items))*20,
			})
		}
	}

	// 通知进度：导入完成
	s.notifyProgress(callback, interfaces.ImportProgress{
		Step:    "done",
		Current: totalSteps,
		Total:   totalSteps,
		Message: "导入完成",
		Percent: 100,
	})

	s.logInfo(fmt.Sprintf("导入完成: 智能体 %d 个, 技能 %d 个, MCP 服务 %d 个",
		len(result.ImportedAgents), len(result.ImportedSkills), len(result.ImportedMcps)))

	return result, nil
}

// rollbackImport 回滚已导入的资源
func (s *ImportService) rollbackImport(result *interfaces.ImportResult) {
	// 回滚顺序：agents → skills → mcps（与导入顺序相反）
	for _, name := range result.ImportedAgents {
		if err := s.agentManager.DeleteAgent(name); err != nil {
			s.logWarn(fmt.Sprintf("回滚智能体 %s 失败: %v", name, err))
		} else {
			s.logInfo(fmt.Sprintf("已回滚智能体: %s", name))
		}
	}
	for _, name := range result.ImportedSkills {
		if err := s.skillManager.DeleteSkill(name); err != nil {
			s.logWarn(fmt.Sprintf("回滚技能 %s 失败: %v", name, err))
		} else {
			s.logInfo(fmt.Sprintf("已回滚技能: %s", name))
		}
	}
	for _, name := range result.ImportedMcps {
		s.toolManager.RemoveMcpClient(name)
		s.logInfo(fmt.Sprintf("已回滚 MCP 服务: %s", name))
	}

	// 清空结果
	result.ImportedAgents = make([]string, 0)
	result.ImportedSkills = make([]string, 0)
	result.ImportedMcps = make([]string, 0)
	result.SkippedItems = make([]string, 0)
}

// importMcp 导入单个 MCP 服务
func (s *ImportService) importMcp(mcpPath string, overwrite bool) error {
	// 读取 MCP 配置文件
	data, err := os.ReadFile(mcpPath)
	if err != nil {
		return fmt.Errorf("读取 MCP 配置失败: %w", err)
	}

	var mcpConfig interfaces.MCPClientConfig
	if err := json.Unmarshal(data, &mcpConfig); err != nil {
		return fmt.Errorf("解析 MCP 配置失败: %w", err)
	}

	// 检查是否已存在
	existingServices, _ := s.toolManager.GetAllMcpServices()
	for _, svc := range existingServices {
		if svc.Name == mcpConfig.Name {
			if !overwrite {
				return fmt.Errorf("MCP 服务 %s 已存在", mcpConfig.Name)
			}
			// 覆盖：先删除再添加
			s.toolManager.RemoveMcpClient(mcpConfig.Name)
			break
		}
	}

	// 添加 MCP 服务
	_, err = s.toolManager.AppendMcpClient(mcpConfig)
	if err != nil {
		return fmt.Errorf("添加 MCP 服务失败: %w", err)
	}

	s.logInfo(fmt.Sprintf("导入 MCP 服务: %s", mcpConfig.Name))
	return nil
}

// importSkill 导入单个技能
func (s *ImportService) importSkill(skillDir string, overwrite bool) error {
	// 读取技能目录名作为技能名称
	dirName := filepath.Base(skillDir)

	// 检查技能是否存在
	_, err := s.skillManager.GetSkill(dirName)
	if err == nil {
		if !overwrite {
			return fmt.Errorf("技能 %s 已存在", dirName)
		}
		// 覆盖：先删除再添加
		s.skillManager.DeleteSkill(dirName)
	}

	// 复制技能目录到目标位置
	targetDir := filepath.Join(s.config.GetRootDir(), "skills", dirName)
	if err := CopyDirectory(skillDir, targetDir); err != nil {
		return fmt.Errorf("复制技能目录失败: %w", err)
	}

	// 通过目录添加技能
	if err := s.skillManager.AddByDir(targetDir); err != nil {
		return fmt.Errorf("添加技能失败: %w", err)
	}

	s.logInfo(fmt.Sprintf("导入技能: %s", dirName))
	return nil
}

// importAgent 导入单个智能体
func (s *ImportService) importAgent(agentPath string, overwrite bool) error {
	// 读取智能体配置文件
	data, err := os.ReadFile(agentPath)
	if err != nil {
		return fmt.Errorf("读取智能体配置失败: %w", err)
	}

	var agent messages.Agent
	if err := json.Unmarshal(data, &agent); err != nil {
		return fmt.Errorf("解析智能体配置失败: %w", err)
	}

	// 检查智能体是否存在
	existing := s.agentManager.GetAgent(agent.Name)
	if existing != nil {
		if !overwrite {
			return fmt.Errorf("智能体 %s 已存在", agent.Name)
		}
		// 覆盖：先删除再添加
		s.agentManager.DeleteAgent(agent.Name)
	}

	// 创建智能体
	_, err = s.agentManager.CreateAgent(agent)
	if err != nil {
		return fmt.Errorf("创建智能体失败: %w", err)
	}

	s.logInfo(fmt.Sprintf("导入智能体: %s", agent.Name))
	return nil
}

// notifyProgress 通知进度
func (s *ImportService) notifyProgress(callback interfaces.ImportProgressCallback, progress interfaces.ImportProgress) {
	if callback != nil {
		callback(progress)
	}
}

// readManifest 读取 manifest.json
func readManifest(filePath string) (*ExportManifest, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, err
	}

	var manifest ExportManifest
	if err := json.Unmarshal(data, &manifest); err != nil {
		return nil, err
	}

	return &manifest, nil
}

// readAgentIndex 读取智能体索引
func readAgentIndex(filePath string) (*AgentIndex, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, err
	}

	var index AgentIndex
	if err := json.Unmarshal(data, &index); err != nil {
		return nil, err
	}

	return &index, nil
}

// readSkillIndex 读取技能索引
func readSkillIndex(filePath string) (*SkillIndex, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, err
	}

	var index SkillIndex
	if err := json.Unmarshal(data, &index); err != nil {
		return nil, err
	}

	return &index, nil
}

// readMcpIndex 读取 MCP 服务索引
func readMcpIndex(filePath string) (*McpIndex, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, err
	}

	var index McpIndex
	if err := json.Unmarshal(data, &index); err != nil {
		return nil, err
	}

	return &index, nil
}

// logInfo 记录信息日志
func (s *ImportService) logInfo(msg string) {
	if s.logger != nil {
		s.logger.Info("[ImportAndExport] " + msg)
	}
}

// logWarn 记录警告日志
func (s *ImportService) logWarn(msg string) {
	if s.logger != nil {
		s.logger.Warn("[ImportAndExport] " + msg)
	}
}
