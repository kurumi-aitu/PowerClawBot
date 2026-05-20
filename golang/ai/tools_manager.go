package ai

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/ai/inner_tools"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"power-claw-bot/mcps"
	"sync"

	serverids "power-claw-bot/common/serverIds"
)

// toolsConfig tools.json 配置文件结构
type toolsConfig struct {
	DisabledTools []string `json:"disabledTools,omitempty"`
}

// ToolsManager 工具管理器实现
type ToolsManager struct {
	tools             []interfaces.ITools
	toolLibrarys      []interfaces.IToolsLibrary
	disabledTools     []string
	config            interfaces.IPowerClawConfig
	logger            interfaces.ILogger
	mcpManager        *mcps.McpManager
	agentAndSkillsLib *inner_tools.AgentAndSkillsManagerLibrary
	mu                sync.Mutex
}

// NewToolsManager 创建工具管理器
func NewToolsManager() *ToolsManager {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()

	return &ToolsManager{
		tools:         make([]interfaces.ITools, 0),
		toolLibrarys:  make([]interfaces.IToolsLibrary, 0),
		disabledTools: make([]string, 0),
		config:        config,
		logger:        logger,
	}
}

// addToolLibrary 添加工具库
func (tm *ToolsManager) addToolLibrary(toolLibrary interfaces.IToolsLibrary) {
	tm.toolLibrarys = append(tm.toolLibrarys, toolLibrary)
	tm.tools = append(tm.tools, toolLibrary.GetTools()...)
}

// removeToolLibrary 删除工具库
func (tm *ToolsManager) removeToolLibrary(toolLibrary interfaces.IToolsLibrary) {
	for i, lib := range tm.toolLibrarys {
		if lib == toolLibrary {
			tm.toolLibrarys = append(tm.toolLibrarys[:i], tm.toolLibrarys[i+1:]...)
			break
		}
	}
	libTools := toolLibrary.GetTools()
	for _, lt := range libTools {
		for i, t := range tm.tools {
			if t.Name == lt.Name {
				tm.tools = append(tm.tools[:i], tm.tools[i+1:]...)
				break
			}
		}
	}
}

// GetTools 获取已加载的工具
func (tm *ToolsManager) GetTools() []interfaces.ITools {
	return tm.tools
}

// GetToolLibrarys 获取工具库
func (tm *ToolsManager) GetToolLibrarys() []interfaces.IToolsLibrary {
	return tm.toolLibrarys
}

// LoadToolsToMemory 加载工具到内存
func (tm *ToolsManager) LoadToolsToMemory() error {
	// 从 serverids 获取依赖管理器
	envManager := serverids.GetProcessEnvManager()
	pageRouterManager := serverids.GetPageRouterManager()
	taskManager := serverids.GetTaskManager()
	skillManager := serverids.GetSkillManager()
	agentManager := serverids.GetAgentManager()
	knowledgeManager := serverids.GetKnowledgeManager()
	agentMemorySystem := serverids.GetAgentMemorySystem()

	// 加载内置工具库
	if tm.logger != nil {
		tm.logger.Info("正在加载内置工具库...")
	}

	tm.addToolLibrary(inner_tools.NewFileOperatorToolLibrary())
	tm.addToolLibrary(inner_tools.NewEnvManagerToolLibrary(envManager))
	tm.addToolLibrary(inner_tools.NewStaticPageManagerLibrary(pageRouterManager))
	tm.addToolLibrary(inner_tools.NewCronTaskToolLibrary(taskManager))

	// AgentAndSkillsManagerLibrary 特殊处理：需要保留引用
	tm.agentAndSkillsLib = inner_tools.NewAgentAndSkillsManagerLibrary(
		skillManager, agentManager, knowledgeManager, tm, tm.logger, agentMemorySystem,
	)
	tm.tools = append(tm.tools, tm.agentAndSkillsLib.GetTools()...)

	if tm.logger != nil {
		tm.logger.Info(fmt.Sprintf("内置工具库加载完成，当前 %d 个工具", len(tm.tools)))
	}

	// 加载 MCP 服务
	if tm.logger != nil {
		tm.logger.Info("正在加载 MCP 服务...")
	}

	tm.mcpManager = mcps.NewMcpManager()
	if err := tm.mcpManager.LoadServices(); err != nil {
		if tm.logger != nil {
			tm.logger.Error("加载 MCP 服务失败", err)
		}
		return err
	}

	if tm.logger != nil {
		tm.logger.Info("MCP 服务加载成功")
	}

	// 将 MCP 工具库添加到工具列表
	libraries := tm.mcpManager.GetToolLibrarys()
	for _, lib := range libraries {
		tm.addToolLibrary(lib)
	}

	if tm.logger != nil {
		tm.logger.Info(fmt.Sprintf("从 %d 个库中加载了 %d 个工具", len(tm.toolLibrarys), len(tm.tools)))
	}

	// 读取 tools.json 配置文件，处理禁用的工具
	toolsDir := filepath.Join(tm.config.GetRootDir(), "tools")
	toolsJsonPath := filepath.Join(toolsDir, "tools.json")
	tm.loadToolsConfig(toolsJsonPath)

	if tm.logger != nil {
		tm.logger.Info(fmt.Sprintf("当前 %d 个工具", len(tm.tools)))
	}
	return nil
}

// loadToolsConfig 加载 tools.json 配置
func (tm *ToolsManager) loadToolsConfig(toolsJsonPath string) {
	if _, err := os.Stat(toolsJsonPath); os.IsNotExist(err) {
		emptyConfig := toolsConfig{DisabledTools: []string{}}
		data, _ := json.MarshalIndent(emptyConfig, "", "  ")
		os.WriteFile(toolsJsonPath, data, 0644)
		tm.disabledTools = []string{}
		return
	}

	data, err := os.ReadFile(toolsJsonPath)
	if err != nil {
		tm.disabledTools = []string{}
		return
	}

	var cfg toolsConfig
	if err := json.Unmarshal(data, &cfg); err != nil {
		tm.disabledTools = []string{}
		return
	}

	tm.disabledTools = cfg.DisabledTools
	if tm.disabledTools == nil {
		tm.disabledTools = []string{}
	}

	// 设置工具的 isEnabled 状态
	for _, disabledName := range tm.disabledTools {
		for i := range tm.tools {
			if tm.tools[i].Name == disabledName {
				tm.tools[i].IsEnabled = boolPtr(false)
				if tm.logger != nil {
					tm.logger.Info(fmt.Sprintf("工具 %s 已被禁用", disabledName))
				}
				break
			}
		}
	}
}

// GetTool 获取工具
func (tm *ToolsManager) GetTool(toolName string) (*interfaces.ITools, error) {
	for i := range tm.tools {
		if tm.tools[i].Name == toolName {
			return &tm.tools[i], nil
		}
	}
	return nil, fmt.Errorf("工具不存在: %s", toolName)
}

// ExecuteTool 执行工具
func (tm *ToolsManager) ExecuteTool(context interfaces.ToolCallContext, args map[string]interface{}) (string, error) {
	tool, err := tm.GetTool(context.ToolName)
	if err != nil {
		return "", err
	}
	if tool.ToolLibrary == nil {
		return "", fmt.Errorf("工具 %s 没有绑定工具库", context.ToolName)
	}
	result, err := tool.ToolLibrary.Call(context, args)
	if err != nil {
		return "", err
	}
	if s, ok := result.(string); ok {
		return s, nil
	}
	return fmt.Sprintf("%v", result), nil
}

// GetEnabledTools 获取所有启用的工具
func (tm *ToolsManager) GetEnabledTools() []interfaces.ITools {
	var result []interfaces.ITools
	for _, tool := range tm.tools {
		if tool.IsEnabled == nil || *tool.IsEnabled {
			result = append(result, tool)
		}
	}
	return result
}

// DisableTool 禁用工具
func (tm *ToolsManager) DisableTool(toolName string) error {
	return tm.modifyToolState(toolName, false)
}

// EnableTool 启用工具
func (tm *ToolsManager) EnableTool(toolName string) error {
	return tm.modifyToolState(toolName, true)
}

// modifyToolState 修改工具状态
func (tm *ToolsManager) modifyToolState(toolName string, isEnabled bool) error {
	tm.mu.Lock()
	defer tm.mu.Unlock()

	found := false
	for i := range tm.tools {
		if tm.tools[i].Name == toolName {
			tm.tools[i].IsEnabled = boolPtr(isEnabled)
			found = true
			break
		}
	}
	if !found {
		return fmt.Errorf("工具不存在: %s", toolName)
	}

	// 更新禁用列表
	if isEnabled {
		for i, name := range tm.disabledTools {
			if name == toolName {
				tm.disabledTools = append(tm.disabledTools[:i], tm.disabledTools[i+1:]...)
				break
			}
		}
	} else {
		has := false
		for _, name := range tm.disabledTools {
			if name == toolName {
				has = true
				break
			}
		}
		if !has {
			tm.disabledTools = append(tm.disabledTools, toolName)
		}
	}

	// 更新配置文件
	toolsDir := filepath.Join(tm.config.GetRootDir(), "tools")
	toolsJsonPath := filepath.Join(toolsDir, "tools.json")
	cfg := toolsConfig{DisabledTools: tm.disabledTools}
	data, _ := json.MarshalIndent(cfg, "", "  ")
	os.WriteFile(toolsJsonPath, data, 0644)

	if tm.logger != nil {
		tm.logger.Info(fmt.Sprintf("工具 %s 已被%s", toolName, map[bool]string{true: "启用", false: "禁用"}[isEnabled]))
	}

	return nil
}

// GetToolsForAgent 获取智能体工具
func (tm *ToolsManager) GetToolsForAgent(agent messages.Agent) ([]interfaces.ITools, error) {
	var targetTools []interfaces.ITools

	// 如果允许调用所有工具，返回所有启用的工具
	if agent.AllowAllTools != nil && *agent.AllowAllTools {
		targetTools = append(targetTools, tm.GetEnabledTools()...)
	}

	// 如果有配置工具列表，添加到目标工具列表
	if len(agent.Tools) > 0 {
		for _, toolName := range agent.Tools {
			tool, err := tm.GetTool(toolName)
			if err != nil {
				continue
			}
			targetTools = append(targetTools, *tool)
		}
	}

	// 如果有技能列表，添加加载和卸载技能的工具
	if tm.agentAndSkillsLib != nil && len(agent.Skills) > 0 {
		targetTools = append(targetTools, tm.agentAndSkillsLib.LoadSkill)
		targetTools = append(targetTools, tm.agentAndSkillsLib.UnloadSkill)
		targetTools = append(targetTools, tm.agentAndSkillsLib.LoadSkillResource)
		targetTools = append(targetTools, tm.agentAndSkillsLib.LoadSkillScript)
	}

	// 如果有子智能体，添加运行子智能体的工具
	if tm.agentAndSkillsLib != nil {
		allowAllAgents := agent.AllowAllAgents != nil && *agent.AllowAllAgents
		hasSubAgents := len(agent.SubAgents) > 0
		if allowAllAgents || hasSubAgents {
			targetTools = append(targetTools, tm.agentAndSkillsLib.RunAgent)
		}
	}

	// 如果有知识库，添加加载知识库的工具
	if tm.agentAndSkillsLib != nil && len(agent.KnowledgeIds) > 0 {
		targetTools = append(targetTools, tm.agentAndSkillsLib.LoadAgentKnowledge)
	}

	// 添加通用记忆工具
	if tm.agentAndSkillsLib != nil {
		targetTools = append(targetTools, tm.agentAndSkillsLib.SaveNoteBook)
		targetTools = append(targetTools, tm.agentAndSkillsLib.ReadNoteBook)
		targetTools = append(targetTools, tm.agentAndSkillsLib.ReadNodeBookIndexContent)
		targetTools = append(targetTools, tm.agentAndSkillsLib.SaveUserPreferenceMemory)
		targetTools = append(targetTools, tm.agentAndSkillsLib.ReadFactMemory)
		targetTools = append(targetTools, tm.agentAndSkillsLib.SaveFactMemory)
	}

	return targetTools, nil
}

// GetMcpToolsLibrarys 获取 MCP 工具库
func (tm *ToolsManager) GetMcpToolsLibrarys() []interfaces.IMcpToolsLibrary {
	if tm.mcpManager == nil {
		return nil
	}
	return tm.mcpManager.GetToolLibrarys()
}

// AppendMcpClient 添加 MCP 客户端
func (tm *ToolsManager) AppendMcpClient(config interfaces.MCPClientConfig) (*interfaces.IMcpToolsLibrary, error) {
	if tm.mcpManager == nil {
		return nil, fmt.Errorf("MCP 管理器未初始化")
	}
	lib, err := tm.mcpManager.AddService(config)
	if err != nil {
		return nil, err
	}
	tm.addToolLibrary(lib)
	return &lib, nil
}

// UpdateMcpClient 更新 MCP 服务配置
func (tm *ToolsManager) UpdateMcpClient(name string, config interfaces.MCPClientConfig) (bool, error) {
	if tm.mcpManager == nil {
		return false, fmt.Errorf("MCP 管理器未初始化")
	}
	return tm.mcpManager.UpdateService(name, config)
}

// RemoveMcpClient 删除 MCP 服务
func (tm *ToolsManager) RemoveMcpClient(name string) (*interfaces.IMcpToolsLibrary, error) {
	if tm.mcpManager == nil {
		return nil, fmt.Errorf("MCP 管理器未初始化")
	}
	lib, err := tm.mcpManager.RemoveService(name)
	if err != nil {
		return nil, err
	}
	if lib != nil {
		tm.removeToolLibrary(lib)
	}
	return &lib, nil
}

// GetMcpClientStatus 获取 MCP 服务状态
func (tm *ToolsManager) GetMcpClientStatus(name string) (bool, error) {
	if tm.mcpManager == nil {
		return false, fmt.Errorf("MCP 管理器未初始化")
	}
	status := tm.mcpManager.GetServiceStatus(name)
	return status.Connected, nil
}

// GetAllMcpClientStatus 获取所有 MCP 服务状态
func (tm *ToolsManager) GetAllMcpClientStatus() map[string]interfaces.McpClientStatus {
	if tm.mcpManager == nil {
		return nil
	}
	return tm.mcpManager.GetAllServiceStatus()
}

// GetAllMcpServices 获取所有 MCP 服务
func (tm *ToolsManager) GetAllMcpServices() ([]interfaces.McpServiceInfo, error) {
	if tm.mcpManager == nil {
		return nil, fmt.Errorf("MCP 管理器未初始化")
	}
	return tm.mcpManager.GetAllServices()
}
