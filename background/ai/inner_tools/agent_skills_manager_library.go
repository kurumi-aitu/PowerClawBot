package inner_tools

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"regexp"
	"strings"
)

// AgentAndSkillsManagerLibrary 智能体和技能管理工具库
type AgentAndSkillsManagerLibrary struct {
	name     string
	describe string
	tools    []interfaces.ITools

	// 特殊工具字段
	RunAgent                 interfaces.ITools
	LoadSkill                interfaces.ITools
	UnloadSkill              interfaces.ITools
	LoadSkillResource        interfaces.ITools
	LoadSkillScript          interfaces.ITools
	LoadAgentKnowledge       interfaces.ITools
	SaveUserPreferenceMemory interfaces.ITools
	SaveNoteBook             interfaces.ITools
	ReadNoteBook             interfaces.ITools
	ReadNodeBookIndexContent interfaces.ITools
	ReadFactMemory           interfaces.ITools
	SaveFactMemory           interfaces.ITools

	skillManager      interfaces.ISkillManager
	agentManager      interfaces.IAgentManager
	knowledgeManager  interfaces.IKnowledgeManager
	toolsManager      interfaces.IToolsManager
	logger            interfaces.ILogger
	agentMemorySystem interfaces.IAgentMemorySystem
}

// NewAgentAndSkillsManagerLibrary 创建智能体和技能管理工具库
func NewAgentAndSkillsManagerLibrary(
	skillManager interfaces.ISkillManager,
	agentManager interfaces.IAgentManager,
	knowledgeManager interfaces.IKnowledgeManager,
	toolsManager interfaces.IToolsManager,
	logger interfaces.ILogger,
	agentMemorySystem interfaces.IAgentMemorySystem,
) *AgentAndSkillsManagerLibrary {
	lib := &AgentAndSkillsManagerLibrary{
		name:              "agentAndSkillsManagerLibrary",
		describe:          "提供代理(Agent)和技能(Skill)的加载和卸载管理",
		skillManager:      skillManager,
		agentManager:      agentManager,
		knowledgeManager:  knowledgeManager,
		toolsManager:      toolsManager,
		logger:            logger,
		agentMemorySystem: agentMemorySystem,
	}
	lib.initSpecialTools()
	lib.initTools()
	return lib
}

// GetName 获取工具库名称
func (l *AgentAndSkillsManagerLibrary) GetName() string { return l.name }

// GetDescribe 获取工具库描述
func (l *AgentAndSkillsManagerLibrary) GetDescribe() string { return l.describe }

// GetTools 获取工具列表
func (l *AgentAndSkillsManagerLibrary) GetTools() []interfaces.ITools { return l.tools }

// GetToolsLibraryType 获取工具库类型
func (l *AgentAndSkillsManagerLibrary) GetToolsLibraryType() interfaces.ToolsLibraryType {
	return interfaces.ToolsLibraryTypeSystem
}

// Call 调用工具
func (l *AgentAndSkillsManagerLibrary) Call(context interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	for _, tool := range l.tools {
		if tool.Name == context.ToolName {
			if handler, ok := l.getHandlers()[context.ToolName]; ok {
				return handler(context, args)
			}
		}
	}
	return nil, fmt.Errorf("工具未找到: %s", context.ToolName)
}

// getHandlers 获取所有工具的处理函数映射
func (l *AgentAndSkillsManagerLibrary) getHandlers() map[string]ToolHandler {
	return map[string]ToolHandler{
		"runAgent":                 l.handleRunAgent,
		"loadSkill":                l.handleLoadSkill,
		"unloadSkill":              l.handleUnloadSkill,
		"loadSkillResource":        l.handleLoadSkillResource,
		"loadSkillScript":          l.handleLoadSkillScript,
		"loadAgentKnowledge":       l.handleLoadAgentKnowledge,
		"saveUserPreferenceMemory": l.handleSaveUserPreferenceMemory,
		"saveNoteBook":             l.handleSaveNoteBook,
		"readNoteBook":             l.handleReadNoteBook,
		"readNodeBookIndexContent": l.handleReadNodeBookIndexContent,
		"readFactMemory":           l.handleReadFactMemory,
		"saveFactMemory":           l.handleSaveFactMemory,
		"askUserQuestion":          l.handleAskUserQuestion,
		"createSkill":              l.handleCreateSkill,
		"createAgent":              l.handleCreateAgent,
		"listAvailableTools":       l.handleListAvailableTools,
		"listAvailableSkills":      l.handleListAvailableSkills,
		"listAvailableKnowledges":  l.handleListAvailableKnowledges,
		"listAvailableAgents":      l.handleListAvailableAgents,
		"getAgentInfo":             l.handleGetAgentInfo,
		"modifyAgent":              l.handleModifyAgent,
		"modifySkill":              l.handleModifySkill,
		"addSkillScript":           l.handleAddSkillScript,
		"addSkillResource":         l.handleAddSkillResource,
	}
}

// initSpecialTools 初始化特殊工具
func (l *AgentAndSkillsManagerLibrary) initSpecialTools() {
	l.RunAgent = makeTool("runAgent", "根据智能体名称运行智能体代理，指定一个智能体代理来完成指定任务，返回智能体的回复", []interfaces.IParamInfo{
		{Name: "agentName", Type: "string", Description: "要运行的智能体名称", Required: true},
		{Name: "message", Type: "string", Description: "需要智能体执行的任务描述，要包含任务的所有必要信息", Required: true},
	}, l)
	l.LoadSkill = makeTool("loadSkill", "根据技能名称加载技能到当前上下文，使技能可用", []interfaces.IParamInfo{
		{Name: "skillName", Type: "string", Description: "要加载的技能名称", Required: true},
	}, l)
	l.UnloadSkill = makeTool("unloadSkill", "卸载当前上下文中的技能，使技能不可用", []interfaces.IParamInfo{}, l)
	l.LoadSkillResource = makeTool("loadSkillResource", "加载当前技能的资源文件内容", []interfaces.IParamInfo{
		{Name: "resourcePath", Type: "string", Description: "资源文件的相对路径", Required: true},
	}, l)
	l.LoadSkillScript = makeTool("loadSkillScript", "加载当前技能的脚本文件内容", []interfaces.IParamInfo{
		{Name: "scriptPath", Type: "string", Description: "脚本文件的相对路径", Required: true},
	}, l)
	l.LoadAgentKnowledge = makeTool("loadAgentKnowledge", "根据查询内容加载当前智能体可访问的知识库内容", []interfaces.IParamInfo{
		{Name: "query", Type: "string", Description: "需要查询的内容，这个参数必须简洁明了包含关键内容的意图和关键词", Required: true},
		{Name: "knowledgeIds", Type: "array", Description: "要查询的知识库ID列表", Required: false},
	}, l)
	l.SaveUserPreferenceMemory = makeTool("saveUserPreferenceMemory", "保存用户偏好相关内容", []interfaces.IParamInfo{
		{Name: "content", Type: "array", Description: "要记忆的内容", Required: true},
		{Name: "islike", Type: "boolean", Description: "是否喜欢", Required: true},
		{Name: "reason", Type: "string", Description: "记忆原因", Required: true},
	}, l)
	l.SaveNoteBook = makeTool("saveNoteBook", "保存符合当前智能体人设的需要记忆的内容到临时笔记", []interfaces.IParamInfo{
		{Name: "index", Type: "number", Description: "记忆索引", Required: true},
		{Name: "title", Type: "string", Description: "记忆标题", Required: true},
		{Name: "content", Type: "string", Description: "要记忆的内容", Required: true},
	}, l)
	l.ReadNoteBook = makeTool("readNoteBook", "读取临时笔记内容", []interfaces.IParamInfo{
		{Name: "indexes", Type: "array", Description: "要读取的笔记序号列表", Required: true},
	}, l)
	l.ReadNodeBookIndexContent = makeTool("readNodeBookIndexContent", "读取当前智能体临时笔记索引内容", []interfaces.IParamInfo{}, l)
	l.ReadFactMemory = makeTool("readFactMemory", "查询用户长期实事记忆", []interfaces.IParamInfo{
		{Name: "query", Type: "string", Description: "查询用户长期记忆的相关内容,查询的问题", Required: true},
	}, l)
	l.SaveFactMemory = makeTool("saveFactMemory", "保存用户长期实事记忆", []interfaces.IParamInfo{
		{Name: "name", Type: "string", Description: "记忆名称", Required: true},
		{Name: "describe", Type: "string", Description: "记忆描述", Required: true},
		{Name: "fact", Type: "string", Description: "记忆内容", Required: true},
	}, l)
}

// initTools 初始化普通工具列表
func (l *AgentAndSkillsManagerLibrary) initTools() {
	l.tools = []interfaces.ITools{
		l.RunAgent,
		l.LoadSkill,
		l.UnloadSkill,
		l.LoadSkillResource,
		l.LoadSkillScript,
		l.LoadAgentKnowledge,
		l.SaveUserPreferenceMemory,
		l.SaveNoteBook,
		l.ReadNoteBook,
		l.ReadNodeBookIndexContent,
		l.ReadFactMemory,
		l.SaveFactMemory,
		makeTool("askUserQuestion", "询问用户一些问题，等待用户根据问题提供反馈", []interfaces.IParamInfo{
			{Name: "question", Type: "string", Description: "要询问用户的问题", Required: true},
			{Name: "items", Type: "array", Description: "提供给用户选择的方案/选项列表，或者给用户提供信息列表", Required: false},
		}, l),
		makeTool("createSkill", "创建一个新的技能(Skill)，需要提供技能名称、描述和提示词等必要信息", []interfaces.IParamInfo{
			{Name: "name", Type: "string", Description: "技能名称，唯一标识符,只能包含中文、字母、数字、下划线和横线", Required: true},
			{Name: "describe", Type: "string", Description: "技能描述，说明技能的用途", Required: true},
			{Name: "prompt", Type: "string", Description: "技能提示词，定义技能的行为和能力", Required: true},
			{Name: "isEnabled", Type: "boolean", Description: "是否启用该技能，默认true", Required: false},
		}, l),
		makeTool("createAgent", "创建一个新的智能体(Agent)，需要提供智能体名称、描述和系统提示词等必要信息", []interfaces.IParamInfo{
			{Name: "name", Type: "string", Description: "智能体名称，唯一标识符,只能包含中文、字母、数字、下划线和横线", Required: true},
			{Name: "describe", Type: "string", Description: "智能体描述，说明智能体的用途", Required: true},
			{Name: "systemPrompt", Type: "string", Description: "系统提示词，定义智能体的角色和行为", Required: true},
			{Name: "tools", Type: "array", Description: "智能体可调用的工具名称列表", Required: false},
			{Name: "skills", Type: "array", Description: "智能体可使用的技能名称列表", Required: false},
			{Name: "subAgents", Type: "array", Description: "智能体可调用的子智能体名称列表", Required: false},
			{Name: "allowAllAgents", Type: "boolean", Description: "是否允许调用所有子智能体，默认false", Required: false},
			{Name: "allowAllTools", Type: "boolean", Description: "是否允许调用所有工具，默认false", Required: false},
			{Name: "allowAllSkills", Type: "boolean", Description: "是否允许调用所有技能，默认false", Required: false},
			{Name: "knowledgeIds", Type: "array", Description: "智能体可访问的知识库ID列表", Required: false},
			{Name: "isEnabled", Type: "boolean", Description: "是否启用该智能体，默认true", Required: false},
		}, l),
		makeTool("listAvailableTools", "查看当前系统中所有可用的工具，返回工具名称和描述的列表", []interfaces.IParamInfo{}, l),
		makeTool("listAvailableSkills", "查看当前系统中所有可用的技能，返回技能名称和描述的列表", []interfaces.IParamInfo{}, l),
		makeTool("listAvailableKnowledges", "查看当前系统中所有可用的知识库，返回知识库的描述和标签列表", []interfaces.IParamInfo{}, l),
		makeTool("listAvailableAgents", "查看当前系统中所有可用的智能体，返回智能体名称和描述的列表", []interfaces.IParamInfo{}, l),
		makeTool("getAgentInfo", "获取智能体的详细信息", []interfaces.IParamInfo{
			{Name: "name", Type: "string", Description: "要获取的智能体名称", Required: true},
		}, l),
		makeTool("modifyAgent", "修改智能体的信息，根据name获取智能体并修改其他字段", []interfaces.IParamInfo{
			{Name: "name", Type: "string", Description: "要修改的智能体名称", Required: true},
			{Name: "describe", Type: "string", Description: "智能体描述", Required: true},
			{Name: "systemPrompt", Type: "string", Description: "系统提示词", Required: true},
			{Name: "tools", Type: "array", Description: "智能体可调用的工具名称列表", Required: false},
			{Name: "skills", Type: "array", Description: "智能体可使用的技能名称列表", Required: false},
			{Name: "subAgents", Type: "array", Description: "智能体可调用的子智能体名称列表", Required: false},
			{Name: "allowAllAgents", Type: "boolean", Description: "是否允许调用所有子智能体", Required: false},
			{Name: "allowAllTools", Type: "boolean", Description: "是否允许调用所有工具", Required: false},
			{Name: "allowAllSkills", Type: "boolean", Description: "是否允许调用所有技能", Required: false},
			{Name: "knowledgeIds", Type: "array", Description: "智能体可访问的知识库ID列表", Required: false},
		}, l),
		makeTool("modifySkill", "修改技能的信息，根据name获取技能并修改其他字段", []interfaces.IParamInfo{
			{Name: "name", Type: "string", Description: "要修改的技能名称", Required: true},
			{Name: "describe", Type: "string", Description: "技能描述", Required: false},
			{Name: "prompt", Type: "string", Description: "技能提示词", Required: false},
		}, l),
		makeTool("addSkillScript", "给指定技能添加脚本文件，会保存在技能的 scripts 目录下", []interfaces.IParamInfo{
			{Name: "skillName", Type: "string", Description: "技能名称", Required: true},
			{Name: "fileName", Type: "string", Description: "脚本文件名（如 test.js, utils.ts, test.py 等）", Required: true},
			{Name: "content", Type: "string", Description: "脚本文件内容", Required: true},
		}, l),
		makeTool("addSkillResource", "给指定技能添加资源文件，会保存在技能的 resources 目录下", []interfaces.IParamInfo{
			{Name: "skillName", Type: "string", Description: "技能名称", Required: true},
			{Name: "fileName", Type: "string", Description: "资源文件名（如 data.json, template.txt 等）", Required: true},
			{Name: "content", Type: "string", Description: "资源文件内容", Required: true},
		}, l),
	}
}

// --- 特殊工具处理函数 ---

func (l *AgentAndSkillsManagerLibrary) handleRunAgent(
	ctx interfaces.ToolCallContext,
	args map[string]interface{}) (interface{}, error) {
	agentName, _, err := GetArg[string](args, "agentName", true)
	if err != nil {
		return nil, err
	}
	message, _, err := GetArg[string](args, "message", true)
	if err != nil {
		return nil, err
	}
	agent := l.agentManager.GetAgent(agentName)
	if agent == nil {
		return nil, fmt.Errorf("智能体 %s 不存在", agentName)
	}
	fromAgent := ""
	if a := ctx.Context.GetAgent(); a != nil {
		fromAgent = a.Name
	}
	messages.PushToWorkflowStackMessage(ctx.Stacks, enums.WorkflowActionRunAgent,
		messages.WorkflowStackMessage{
			Agent:          agentName,
			FromStackIndex: ctx.Context.GetCurrentRunStackIndex(),
			FromAgent:      fromAgent,
			FunctionCallId: ctx.ToolCallId,
			Message:        message,
		},
	)
	return true, nil
}

func (l *AgentAndSkillsManagerLibrary) handleLoadSkill(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	skillName, _, err := GetArg[string](args, "skillName", true)
	if err != nil {
		return nil, err
	}
	skill, err := l.skillManager.GetSkill(skillName)
	if err != nil || skill == nil {
		if ctx.Context.GetSkillUsage() != nil {
			ctx.Context.GetSkillUsage().AddFail(skillName)
		}
		return nil, fmt.Errorf("技能不存在: %s", skillName)
	}
	if ctx.Context.GetSkillUsage() != nil {
		ctx.Context.GetSkillUsage().AddSuccess(skillName)
	}
	ctx.Context.SetSkill(skill)
	return map[string]interface{}{"success": true, "message": fmt.Sprintf("技能加载成功: %s", skillName)}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleUnloadSkill(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	ctx.Context.SetSkill(nil)
	return map[string]interface{}{"success": true, "message": "技能卸载成功"}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleLoadSkillResource(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	resourcePath, _, err := GetArg[string](args, "resourcePath", true)
	if err != nil {
		return nil, err
	}
	skill := ctx.Context.GetSkill()
	if skill == nil {
		return nil, fmt.Errorf("当前上下文中没有加载技能")
	}
	filePath := filepath.Join(skill.RootDir, "resources", resourcePath)
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, fmt.Errorf("加载技能资源失败: %s", err)
	}
	return map[string]interface{}{"success": true, "content": string(data)}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleLoadSkillScript(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	scriptPath, _, err := GetArg[string](args, "scriptPath", true)
	if err != nil {
		return nil, err
	}
	skill := ctx.Context.GetSkill()
	if skill == nil {
		return nil, fmt.Errorf("当前上下文中没有加载技能")
	}
	filePath := filepath.Join(skill.RootDir, "scripts", scriptPath)
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, fmt.Errorf("加载技能脚本失败: %s", err)
	}
	return map[string]interface{}{"success": true, "content": string(data)}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleLoadAgentKnowledge(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	query, _, err := GetArg[string](args, "query", true)
	if err != nil {
		return nil, err
	}
	agent := ctx.Context.GetAgent()
	if agent == nil {
		return nil, fmt.Errorf("当前上下文中没有智能体")
	}

	knowledgeIdsRaw, _, _ := GetArg[[]interface{}](args, "knowledgeIds", false)
	knowledgeIds := toStringSlice(knowledgeIdsRaw)
	if len(knowledgeIds) == 0 {
		knowledgeIds = agent.KnowledgeIds
	}
	if len(knowledgeIds) == 0 {
		return nil, fmt.Errorf("当前智能体没有配置知识库访问权限")
	}

	if l.logger != nil {
		l.logger.Info(fmt.Sprintf("查询: %s, 查询知识库: %s", query, strings.Join(knowledgeIds, ", ")))
	}

	knowledgeSlices, err := l.knowledgeManager.QueryKnowledges(query, knowledgeIds)
	if err != nil {
		return nil, err
	}

	// 首次查询未找到结果，尝试重新生成查询语句
	if len(knowledgeSlices) == 0 {
		if l.logger != nil {
			l.logger.Info("首次查询未找到结果")
		}
		newQueries, regenErr := l.regenerateQueries(query, ctx.Context)
		if regenErr == nil {
			for _, newQuery := range newQueries {
				newSlices, qErr := l.knowledgeManager.QueryKnowledges(newQuery, knowledgeIds)
				if qErr == nil && len(newSlices) > 0 {
					knowledgeSlices = newSlices
					if l.logger != nil {
						l.logger.Info(fmt.Sprintf("使用新查询语句 \"%s\" 找到了%d个片段", newQuery, len(newSlices)))
					}
					break
				}
			}
		}
		if len(knowledgeSlices) == 0 {
			return nil, fmt.Errorf("未找到相关知识")
		}
	}

	if l.logger != nil {
		l.logger.Info(fmt.Sprintf("查询到%d个知识库片段", len(knowledgeSlices)))
	}

	// 构建知识库内容
	var slicesForAnalysis strings.Builder
	for i, slice := range knowledgeSlices {
		if i > 0 {
			slicesForAnalysis.WriteString("\n\n---\n\n")
		}
		slicesForAnalysis.WriteString(fmt.Sprintf("片段[%s]:\n%s", slice.Id, slice.Content))
	}

	knowledgeContent, err := fakeAgentToAsk(
		"你是一个精准的知识筛选助手。你的任务是分析用户查询和知识库片段，找出与查询真正相关的片段。\n规则：\n1. 仔细分析用户查询的意图和关键词\n2. 评估每个知识片段与查询的相关性\n3. 只保留直接相关或间接有用（提供背景信息）的片段\n4. 剔除完全无关的内容\n5. 尽量保留原文，不要改写",
		fmt.Sprintf("# 知识内容如下:\n%s\n主要任务: 帮我提取出与查询的主题 `%s` 相关的知识内容，剔除无关的消息。", slicesForAnalysis.String(), query),
		ctx.Context,
		"knowledge_filter",
		"从知识库中筛选与用户查询相关的片段",
	)
	if err != nil {
		return nil, err
	}

	return map[string]interface{}{"success": true, "knowledgeContent": knowledgeContent}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleSaveUserPreferenceMemory(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	contentRaw, _, err := GetArg[[]interface{}](args, "content", true)
	if err != nil {
		return nil, err
	}
	content := toStringSlice(contentRaw)
	islike, _, err := GetArg[bool](args, "islike", true)
	if err != nil {
		return nil, err
	}
	reason, _, err := GetArg[string](args, "reason", true)
	if err != nil {
		return nil, err
	}

	if len(content) == 0 {
		return nil, fmt.Errorf("记忆内容(content)不能为空")
	}
	if !islike {
		return nil, fmt.Errorf("是否喜欢(islike)不能为空")
	}
	if reason == "" {
		return nil, fmt.Errorf("记忆原因(reason)不能为空")
	}

	username := ctx.Context.GetUserSessionContext().GetUsername()
	err = l.agentMemorySystem.SaveUserPreference(username, interfaces.UserPreference{
		Islike:   islike,
		Contents: content,
		Reason:   reason,
	}, ctx.Context)
	if err != nil {
		return nil, err
	}

	return map[string]interface{}{"success": true, "message": "用户偏好记忆保存成功"}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleSaveNoteBook(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	index, _, err := GetArg[int](args, "index", true)
	if err != nil {
		return nil, err
	}
	title, _, err := GetArg[string](args, "title", true)
	if err != nil {
		return nil, err
	}
	content, _, err := GetArg[string](args, "content", true)
	if err != nil {
		return nil, err
	}
	if index == 0 || title == "" || content == "" {
		return nil, fmt.Errorf("记忆索引、标题、内容不能为空")
	}
	if err := ctx.Context.SaveToMemory(index, title, content); err != nil {
		return nil, err
	}
	return map[string]interface{}{"success": true, "message": fmt.Sprintf("记忆索引 %d 已保存", index)}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleReadNoteBook(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	indexesRaw, _, err := GetArg[[]interface{}](args, "indexes", true)
	if err != nil {
		return nil, err
	}
	indexes := make([]string, 0, len(indexesRaw))
	for _, v := range indexesRaw {
		indexes = append(indexes, fmt.Sprintf("%v", v))
	}
	if len(indexes) == 0 {
		return nil, fmt.Errorf("要读取的笔记序号列表不能为空")
	}
	memoryIndex, err := ctx.Context.LoadMemoryContent(indexes)
	if err != nil {
		return nil, err
	}
	return map[string]interface{}{"success": true, "memoryIndex": memoryIndex}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleReadNodeBookIndexContent(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	memoryIndex, err := ctx.Context.LoadMemoryIndexContext()
	if err != nil {
		return nil, err
	}
	return map[string]interface{}{"success": true, "memoryIndex": memoryIndex}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleReadFactMemory(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	query, _, err := GetArg[string](args, "query", true)
	if err != nil {
		return nil, err
	}
	memory, err := l.agentMemorySystem.Rememory(query, ctx.Context)
	if err != nil {
		return nil, err
	}
	return map[string]interface{}{"success": true, "memory": memory}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleSaveFactMemory(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	name, _, err := GetArg[string](args, "name", true)
	if err != nil {
		return nil, err
	}
	describe, _, err := GetArg[string](args, "describe", true)
	if err != nil {
		return nil, err
	}
	fact, _, err := GetArg[string](args, "fact", true)
	if err != nil {
		return nil, err
	}
	if name == "" || describe == "" || fact == "" {
		return nil, fmt.Errorf("记忆名称、描述、内容不能为空")
	}
	if err := l.agentMemorySystem.SaveFactMemory(name, describe, fact, ctx.Context); err != nil {
		return nil, err
	}
	return map[string]interface{}{"success": true, "message": "用户长期记忆保存成功"}, nil
}

// --- 普通工具处理函数 ---

func (l *AgentAndSkillsManagerLibrary) handleAskUserQuestion(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	question, _, err := GetArg[string](args, "question", true)
	if err != nil {
		return nil, err
	}
	itemsRaw, _, _ := GetArg[[]interface{}](args, "items", false)
	items := toStringSlice(itemsRaw)
	agentName := ""
	if a := ctx.Context.GetAgent(); a != nil {
		agentName = a.Name
	}
	messages.PushToWorkflowStackMessage(ctx.Stacks, enums.WorkflowActionRunAskUser, messages.WorkflowStackMessage{
		Agent:          agentName,
		FromStackIndex: ctx.Context.GetCurrentRunStackIndex(),
		AskMessage:     question,
		Items:          items,
		FunctionCallId: ctx.ToolCallId,
	},
	)
	return true, nil
}

func (l *AgentAndSkillsManagerLibrary) handleCreateSkill(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	name, _, err := GetArg[string](args, "name", true)
	if err != nil {
		return nil, err
	}
	name = strings.TrimSpace(name)
	describe, _, err := GetArg[string](args, "describe", true)
	if err != nil {
		return nil, err
	}
	describe = strings.TrimSpace(describe)
	prompt, _, err := GetArg[string](args, "prompt", true)
	if err != nil {
		return nil, err
	}
	prompt = strings.TrimSpace(prompt)
	isEnabled, exists, _ := GetArg[bool](args, "isEnabled", false)
	if !exists {
		isEnabled = true // 默认值
	}

	if name == "" {
		return nil, fmt.Errorf("技能名称(name)不能为空")
	}
	if describe == "" {
		return nil, fmt.Errorf("技能描述(describe)不能为空")
	}
	if prompt == "" {
		return nil, fmt.Errorf("技能提示词(prompt)不能为空")
	}
	if !isValidName(name) {
		return nil, fmt.Errorf("技能名称只能包含中文、字母、数字、下划线和横线")
	}

	existing, _ := l.skillManager.GetSkill(name)
	if existing != nil {
		return nil, fmt.Errorf("技能 '%s' 已存在，请使用不同的名称", name)
	}

	skill := messages.Skill{
		Name:      name,
		Describe:  describe,
		Prompt:    prompt,
		Global:    true,
		IsEnabled: &isEnabled,
	}
	created, err := l.skillManager.CreateSkill(skill)
	if err != nil {
		return nil, err
	}
	return map[string]interface{}{
		"success": true,
		"message": fmt.Sprintf("技能 '%s' 创建成功", name),
		"skill":   map[string]interface{}{"name": created.Name, "skillDir": created.RootDir},
	}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleCreateAgent(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	name, _, err := GetArg[string](args, "name", true)
	if err != nil {
		return nil, err
	}
	name = strings.TrimSpace(name)
	describe, _, err := GetArg[string](args, "describe", true)
	if err != nil {
		return nil, err
	}
	describe = strings.TrimSpace(describe)
	systemPrompt, _, err := GetArg[string](args, "systemPrompt", true)
	if err != nil {
		return nil, err
	}
	systemPrompt = strings.TrimSpace(systemPrompt)

	if name == "" {
		return nil, fmt.Errorf("智能体名称(name)不能为空")
	}
	if describe == "" {
		return nil, fmt.Errorf("智能体描述(describe)不能为空")
	}
	if systemPrompt == "" {
		return nil, fmt.Errorf("系统提示词(systemPrompt)不能为空")
	}
	if !isValidName(name) {
		return nil, fmt.Errorf("智能体名称只能包含中文、字母、数字、下划线和横线")
	}

	agent := l.agentManager.GetAgent(name)
	if agent != nil {
		return nil, fmt.Errorf("智能体 '%s' 已存在，请使用不同的名称", name)
	}

	temperature := 1.0
	if v, ok := args["temperature"]; ok {
		if f, ok := v.(float64); ok {
			if f < 0 || f > 2 {
				return nil, fmt.Errorf("temperature 必须在 0 到 2 之间")
			}
			temperature = f
		}
	}

	toolsRaw, _, _ := GetArg[[]interface{}](args, "tools", false)
	skillsRaw, _, _ := GetArg[[]interface{}](args, "skills", false)
	modelsRaw, _, _ := GetArg[[]interface{}](args, "models", false)
	subAgentsRaw, _, _ := GetArg[[]interface{}](args, "subAgents", false)
	knowledgeIdsRaw, _, _ := GetArg[[]interface{}](args, "knowledgeIds", false)

	newAgent := messages.Agent{
		Name:           name,
		Describe:       describe,
		SystemPrompt:   systemPrompt,
		Tools:          toStringSlice(toolsRaw),
		Skills:         toStringSlice(skillsRaw),
		Models:         toStringSlice(modelsRaw),
		SubAgents:      toStringSlice(subAgentsRaw),
		KnowledgeIds:   toStringSlice(knowledgeIdsRaw),
		Temperature:    &temperature,
		AllowAllAgents: boolPtrFromArgs(args, "allowAllAgents", false),
		AllowAllTools:  boolPtrFromArgs(args, "allowAllTools", false),
		AllowAllSkills: boolPtrFromArgs(args, "allowAllSkills", false),
		IsEnabled:      boolPtrFromArgs(args, "isEnabled", true),
	}

	_, err = l.agentManager.CreateAgent(newAgent)
	if err != nil {
		return nil, err
	}
	return map[string]interface{}{"success": true, "message": fmt.Sprintf("智能体 '%s' 创建成功", name)}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleListAvailableTools(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	toolsList := make([]map[string]string, 0)
	if l.toolsManager != nil {
		for _, tool := range l.toolsManager.GetTools() {
			toolsList = append(toolsList, map[string]string{"name": tool.Name, "describe": tool.Describe})
		}
	}
	return map[string]interface{}{"success": true, "count": len(toolsList), "tools": toolsList}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleListAvailableSkills(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	skillsList := make([]map[string]string, 0)
	if l.skillManager != nil {
		for _, skill := range l.skillManager.GetSkills() {
			skillsList = append(skillsList, map[string]string{"name": skill.Name, "describe": skill.Describe})
		}
	}
	return map[string]interface{}{"success": true, "count": len(skillsList), "skills": skillsList}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleListAvailableKnowledges(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	knowledges, err := l.knowledgeManager.ListKnowledge()
	if err != nil {
		return nil, err
	}
	knowledgeList := make([]map[string]interface{}, 0, len(knowledges))
	for _, k := range knowledges {
		knowledgeList = append(knowledgeList, map[string]interface{}{
			"id":          k.Id,
			"name":        k.Name,
			"description": k.Description,
			"tags":        k.Tags,
		})
	}
	return map[string]interface{}{"success": true, "count": len(knowledgeList), "knowledges": knowledgeList}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleListAvailableAgents(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	agentsList := make([]map[string]interface{}, 0)
	if l.agentManager != nil {
		for _, agent := range l.agentManager.GetAgents() {
			isEnabled := true
			if agent.IsEnabled != nil {
				isEnabled = *agent.IsEnabled
			}
			agentsList = append(agentsList, map[string]interface{}{
				"name":      agent.Name,
				"describe":  agent.Describe,
				"isEnabled": isEnabled,
			})
		}
	}
	return map[string]interface{}{"success": true, "count": len(agentsList), "agents": agentsList}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleGetAgentInfo(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	name, _, err := GetArg[string](args, "name", true)
	if err != nil {
		return nil, err
	}
	agents := l.agentManager.GetAgents()
	for _, agent := range agents {
		if agent.Name == name {
			return map[string]interface{}{"success": true, "agent": agent}, nil
		}
	}
	return map[string]interface{}{"success": true, "agent": nil}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleModifyAgent(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	name, _, err := GetArg[string](args, "name", true)
	if err != nil {
		return nil, err
	}
	if name == "" {
		return nil, fmt.Errorf("智能体名称(name)不能为空")
	}

	agent := l.agentManager.GetAgent(name)
	if agent == nil {
		return nil, fmt.Errorf("智能体 '%s' 不存在", name)
	}

	updated := agent
	describeVal, _, err := GetArg[string](args, "describe", true)
	if err != nil {
		return nil, err
	}
	if describeVal != "" {
		updated.Describe = describeVal
	} else {
		updated.Describe = agent.Describe
	}
	systemPromptVal, _, err := GetArg[string](args, "systemPrompt", true)
	if err != nil {
		return nil, err
	}
	if systemPromptVal != "" {
		updated.SystemPrompt = systemPromptVal
	} else {
		updated.SystemPrompt = agent.SystemPrompt
	}

	toolsRaw, exists, _ := GetArg[[]interface{}](args, "tools", false)
	if exists {
		updated.Tools = toStringSlice(toolsRaw)
	}
	skillsRaw, exists, _ := GetArg[[]interface{}](args, "skills", false)
	if exists {
		updated.Skills = toStringSlice(skillsRaw)
	}
	subAgentsRaw, exists, _ := GetArg[[]interface{}](args, "subAgents", false)
	if exists {
		updated.SubAgents = toStringSlice(subAgentsRaw)
	}
	knowledgeIdsRaw, exists, _ := GetArg[[]interface{}](args, "knowledgeIds", false)
	if exists {
		updated.KnowledgeIds = toStringSlice(knowledgeIdsRaw)
	}
	if v, ok := args["allowAllAgents"]; ok {
		if b, ok := v.(bool); ok {
			updated.AllowAllAgents = &b
		}
	}
	if v, ok := args["allowAllTools"]; ok {
		if b, ok := v.(bool); ok {
			updated.AllowAllTools = &b
		}
	}
	if v, ok := args["allowAllSkills"]; ok {
		if b, ok := v.(bool); ok {
			updated.AllowAllSkills = &b
		}
	}
	if v, ok := args["isEnabled"]; ok {
		if b, ok := v.(bool); ok {
			updated.IsEnabled = &b
		}
	}

	err = l.agentManager.UpdateAgent(*updated)
	if err != nil {
		return nil, err
	}
	return map[string]interface{}{"success": true, "message": fmt.Sprintf("智能体 '%s' 修改成功", name)}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleModifySkill(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	name, _, err := GetArg[string](args, "name", true)
	if err != nil {
		return nil, err
	}
	if name == "" {
		return nil, fmt.Errorf("技能名称(name)不能为空")
	}

	existing, err := l.skillManager.GetSkill(name)
	if err != nil || existing == nil {
		return nil, fmt.Errorf("技能 '%s' 不存在", name)
	}

	updated := *existing
	if v, _, _ := GetArg[string](args, "describe", false); v != "" {
		updated.Describe = v
	}
	if v, _, _ := GetArg[string](args, "prompt", false); v != "" {
		updated.Prompt = v
	}
	updated.Global = true

	_, err = l.skillManager.UpdateSkill(updated)
	if err != nil {
		return nil, err
	}
	return map[string]interface{}{"success": true, "message": fmt.Sprintf("技能 '%s' 修改成功", name)}, nil
}

func (l *AgentAndSkillsManagerLibrary) handleAddSkillScript(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	return l.addSkillFile(ctx, args, "scripts")
}

func (l *AgentAndSkillsManagerLibrary) handleAddSkillResource(ctx interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	return l.addSkillFile(ctx, args, "resources")
}

func (l *AgentAndSkillsManagerLibrary) addSkillFile(ctx interfaces.ToolCallContext, args map[string]interface{}, subdir string) (interface{}, error) {
	skillName, _, err := GetArg[string](args, "skillName", true)
	if err != nil {
		return nil, err
	}
	skillName = strings.TrimSpace(skillName)
	fileName, _, err := GetArg[string](args, "fileName", true)
	if err != nil {
		return nil, err
	}
	fileName = strings.TrimSpace(fileName)
	content, _, err := GetArg[string](args, "content", true)
	if err != nil {
		return nil, err
	}

	if skillName == "" {
		return nil, fmt.Errorf("技能名称(skillName)不能为空")
	}
	if fileName == "" {
		return nil, fmt.Errorf("文件名(fileName)不能为空")
	}
	if strings.Contains(fileName, "..") || strings.Contains(fileName, "/") || strings.Contains(fileName, "\\") {
		return nil, fmt.Errorf("文件名包含非法字符")
	}

	skill, err := l.skillManager.GetSkill(skillName)
	if err != nil || skill == nil {
		return nil, fmt.Errorf("技能 '%s' 不存在", skillName)
	}

	dir := filepath.Join(skill.RootDir, subdir)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, err
	}
	filePath := filepath.Join(dir, fileName)
	if err := os.WriteFile(filePath, []byte(content), 0644); err != nil {
		return nil, err
	}

	return map[string]interface{}{
		"success": true,
		"message": fmt.Sprintf("文件 '%s' 已添加到技能 '%s'", fileName, skillName),
		"path":    fmt.Sprintf("%s/%s", subdir, fileName),
	}, nil
}

// regenerateQueries 使用大模型重新生成查询语句
func (l *AgentAndSkillsManagerLibrary) regenerateQueries(originalQuery string, agentCtx interfaces.IAgentBuildMessageContext) ([]string, error) {
	if l.logger != nil {
		l.logger.Info("尝试使用大模型重新生成查询语句")
	}

	newQueriesResponse, err := fakeAgentToAsk(
		"你是一个专业的查询优化助手。你的任务是根据用户的原始查询生成3个不同写法但意图相同的查询语句。",
		fmt.Sprintf(`原始查询主题: "%s"

请基于这个查询主题，生成3个字数相近但表述不同的查询语句。这些语句应该：
1. 保持与原查询相同的核心意图和主题
2. 使用不同的表达方式和关键词
3. 适合用于向量数据库检索

严格按照以下JSON格式返回，不要添加任何其他说明文字：
["查询语句1", "查询语句2", "查询语句3"]`, originalQuery),
		agentCtx,
		"query_regenerator",
		"重新生成知识库查询语句",
	)
	if err != nil {
		return nil, err
	}

	startIndex := strings.Index(newQueriesResponse, "[")
	endIndex := strings.LastIndex(newQueriesResponse, "]")
	if startIndex == -1 || endIndex == -1 || startIndex >= endIndex {
		return nil, fmt.Errorf("大模型返回的内容中未找到有效的 JSON 数组")
	}

	jsonContent := newQueriesResponse[startIndex : endIndex+1]
	var newQueries []string
	if err := json.Unmarshal([]byte(jsonContent), &newQueries); err != nil {
		return nil, fmt.Errorf("解析查询语句失败: %s", err)
	}
	if len(newQueries) == 0 {
		return nil, fmt.Errorf("无法生成有效的查询语句")
	}

	if l.logger != nil {
		l.logger.Info(fmt.Sprintf("生成了%d个新查询语句: %s", len(newQueries), strings.Join(newQueries, ", ")))
	}
	return newQueries, nil
}

// fakeAgentToAsk 使用 LLM 代理进行问答
func fakeAgentToAsk(systemPrompt string, prompt string, agentCtx interfaces.IAgentBuildMessageContext, agentName string, agentDescribe string) (string, error) {
	model := serverids.GetModel()
	if model == nil {
		return "", fmt.Errorf("未找到模型服务")
	}

	tmpContext := agentCtx.ForkContext()
	isEnabled := true
	temperature := 1.0
	tmpContext.SetAgent(&messages.Agent{
		IsFake:       true,
		Name:         agentName,
		Describe:     agentDescribe,
		SystemPrompt: systemPrompt,
		IsEnabled:    &isEnabled,
		Temperature:  &temperature,
	})
	tmpContext.AppendMessage(messages.NewUserMessage(prompt, agentName, nil))

	res, err := model.Chat(tmpContext)
	if err != nil {
		return "", err
	}
	return res.Content, nil
}

// --- 辅助函数 ---
func isValidName(name string) bool {
	matched, _ := regexp.MatchString("^[a-zA-Z0-9一-龥_-]+$", name)
	return matched
}

func toStringSlice(v []interface{}) []string {
	if v == nil {
		return nil
	}
	result := make([]string, 0, len(v))
	for _, item := range v {
		result = append(result, fmt.Sprintf("%v", item))
	}
	return result
}

func boolPtrFromArgs(args map[string]interface{}, key string, defaultVal bool) *bool {
	if v, ok := args[key]; ok {
		if b, ok := v.(bool); ok {
			return &b
		}
	}
	return &defaultVal
}
