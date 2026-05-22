package workflow

import (
	"encoding/json"
	"fmt"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"strings"
)

// CommandMessageHandle 命令消息处理类，实现 IHandleCommandMessage 接口
type CommandMessageHandle struct {
	logger            interfaces.ILogger
	skillManager      interfaces.ISkillManager
	agentManager      interfaces.IAgentManager
	toolsManager      interfaces.IToolsManager
	messageMiddleware interfaces.IMessageOrientedMiddleware
}

// NewCommandMessageHandle 创建命令消息处理类
func NewCommandMessageHandle() *CommandMessageHandle {
	logger := serverids.GetLogger()
	skillManager := serverids.GetSkillManager()
	agentManager := serverids.GetAgentManager()
	toolsManager := serverids.GetToolsManager()
	messageMiddleware := serverids.GetMessageOrientedMiddleware()

	return &CommandMessageHandle{
		logger:            logger,
		skillManager:      skillManager,
		agentManager:      agentManager,
		toolsManager:      toolsManager,
		messageMiddleware: messageMiddleware,
	}
}

// OnInputCommandMessage 尝试处理命令消息
func (h *CommandMessageHandle) OnInputCommandMessage(message string, context interfaces.IAgentBuildMessageContext) (bool, error) {
	trimmedMessage := strings.TrimSpace(message)

	// 处理 /skills 命令
	if trimmedMessage == "/skills" {
		h.handleSkillsCommand(context)
		h.sendOnceDone(context)
		return true, nil
	}

	// 处理 /tools 命令
	if trimmedMessage == "/tools" {
		h.handleToolsCommand(context)
		h.sendOnceDone(context)
		return true, nil
	}

	// 处理 /agents 命令
	if trimmedMessage == "/agents" {
		h.handleAgentsCommand(context)
		h.sendOnceDone(context)
		return true, nil
	}

	// 处理 /execute 命令
	if strings.HasPrefix(trimmedMessage, "/execute ") {
		h.handleExecuteCommand(trimmedMessage, context)
		h.sendOnceDone(context)
		return true, nil
	}

	// 处理 /check_agent 命令
	if strings.HasPrefix(trimmedMessage, "/check_agent ") {
		args := strings.Split(trimmedMessage, " ")
		if len(args) >= 2 {
			agentName := args[1]
			h.handleCheckAgentCommand(agentName, context)
			h.sendOnceDone(context)
		}
		return true, nil
	}

	return false, nil
}

// sendOnceDone 发送一次回答结束事件
func (h *CommandMessageHandle) sendOnceDone(context interfaces.IAgentBuildMessageContext) {
	if h.messageMiddleware == nil || context.GetUserSessionContext() == nil {
		return
	}
	agent := context.GetAgent()
	agentName := ""
	if agent != nil {
		agentName = agent.Name
	}
	h.messageMiddleware.SendMessageEvent(
		context.GetUserSessionContext().GetSessionId(),
		agent,
		enums.ChannelMessageTypeOnceDone,
		map[string]interface{}{"agentName": agentName},
	)
}

// sendAssistantMessage 发送助手消息
func (h *CommandMessageHandle) sendAssistantMessage(context interfaces.IAgentBuildMessageContext, message string) {
	if h.messageMiddleware == nil || context.GetUserSessionContext() == nil {
		return
	}
	agent := context.GetAgent()
	agentName := ""
	if agent != nil {
		agentName = agent.Name
	}
	h.messageMiddleware.SendMessageEvent(
		context.GetUserSessionContext().GetSessionId(),
		agent,
		enums.ChannelMessageTypeAssistantMessage,
		map[string]interface{}{
			"agentName": agentName,
			"message":   message,
		},
	)
}

// handleCheckAgentCommand 处理 /check_agent 命令
func (h *CommandMessageHandle) handleCheckAgentCommand(agentName string, context interfaces.IAgentBuildMessageContext) {
	agent := h.agentManager.GetAgent(agentName)
	if agent == nil {
		h.sendAssistantMessage(context, fmt.Sprintf("智能体 %s 不存在", agentName))
		return
	}

	var markdown strings.Builder
	markdown.WriteString(fmt.Sprintf("# Agent 信息: %s\n\n", agent.Name))
	markdown.WriteString(fmt.Sprintf("**描述:** %s\n\n", agent.Describe))

	// 展示子 Agents
	markdown.WriteString("## 子 Agents\n\n")
	if len(agent.SubAgents) > 0 {
		markdown.WriteString("| 子Agent名称 |\n")
		markdown.WriteString("|------------|\n")
		for _, subAgent := range agent.SubAgents {
			markdown.WriteString(fmt.Sprintf("| %s |\n", subAgent))
		}
	} else if agent.AllowAllAgents != nil && *agent.AllowAllAgents {
		markdown.WriteString("*允许所有子Agent*\n")
	} else {
		markdown.WriteString("*暂无子Agent*\n")
	}
	markdown.WriteString("\n")

	// 展示 Skills
	markdown.WriteString("## 技能 (Skills)\n\n")
	if len(agent.Skills) > 0 {
		markdown.WriteString("| 技能名称 |\n")
		markdown.WriteString("|----------|\n")
		for _, skill := range agent.Skills {
			markdown.WriteString(fmt.Sprintf("| %s |\n", skill))
		}
	} else if agent.AllowAllSkills != nil && *agent.AllowAllSkills {
		markdown.WriteString("*允许所有技能*\n")
	} else {
		markdown.WriteString("*暂无技能*\n")
	}
	markdown.WriteString("\n")

	// 展示 Tools
	markdown.WriteString("## 工具 (Tools)\n\n")
	if len(agent.Tools) > 0 {
		markdown.WriteString("| 工具名称 |\n")
		markdown.WriteString("|----------|\n")
		for _, tool := range agent.Tools {
			markdown.WriteString(fmt.Sprintf("| %s |\n", tool))
		}
	} else if agent.AllowAllTools != nil && *agent.AllowAllTools {
		markdown.WriteString("*允许所有工具*\n")
	} else {
		markdown.WriteString("*暂无工具*\n")
	}
	markdown.WriteString("\n")

	// 展示知识库
	if len(agent.KnowledgeIds) > 0 {
		markdown.WriteString("## 知识库 (Knowledge)\n\n")
		markdown.WriteString("| 知识库ID |\n")
		markdown.WriteString("|----------|\n")
		for _, knowledgeId := range agent.KnowledgeIds {
			markdown.WriteString(fmt.Sprintf("| %s |\n", knowledgeId))
		}
		markdown.WriteString("\n")
	}

	h.sendAssistantMessage(context, markdown.String())
}

// handleSkillsCommand 处理 /skills 命令
func (h *CommandMessageHandle) handleSkillsCommand(context interfaces.IAgentBuildMessageContext) {
	if h.skillManager == nil {
		h.sendAssistantMessage(context, "技能管理器未初始化")
		return
	}

	skills := h.skillManager.GetSkills()
	if len(skills) == 0 {
		h.sendAssistantMessage(context, "暂无可用技能")
		return
	}

	var markdown strings.Builder
	markdown.WriteString("| 技能名称 | 技能描述 |\n")
	markdown.WriteString("|----------|----------|\n")

	for _, skill := range skills {
		name := skill.Name
		if name == "" {
			name = "未命名"
		}
		description := skill.Describe
		if description == "" {
			description = "无描述"
		}
		if len(description) > 50 {
			description = description[:100] + "..."
		}
		markdown.WriteString(fmt.Sprintf("| %s | %s |\n", name, description))
	}

	h.sendAssistantMessage(context, markdown.String())
}

// handleToolsCommand 处理 /tools 命令
func (h *CommandMessageHandle) handleToolsCommand(context interfaces.IAgentBuildMessageContext) {
	if h.toolsManager == nil {
		h.sendAssistantMessage(context, "工具管理器未初始化")
		return
	}

	tools := h.toolsManager.GetTools()
	if len(tools) == 0 {
		h.sendAssistantMessage(context, "暂无可用工具")
		return
	}

	var markdown strings.Builder
	markdown.WriteString("| 工具名称 | 工具描述 |\n")
	markdown.WriteString("|----------|----------|\n")

	for _, tool := range tools {
		name := tool.Name
		if name == "" {
			name = "未命名"
		}
		description := tool.Describe
		if description == "" {
			description = "无描述"
		}
		if len(description) > 100 {
			description = description[:100] + "..."
		}
		markdown.WriteString(fmt.Sprintf("| %s | %s |\n", name, description))
	}

	h.sendAssistantMessage(context, markdown.String())
}

// handleAgentsCommand 处理 /agents 命令
func (h *CommandMessageHandle) handleAgentsCommand(context interfaces.IAgentBuildMessageContext) {
	if h.agentManager == nil {
		h.sendAssistantMessage(context, "代理管理器未初始化")
		return
	}

	agents := h.agentManager.GetAgents()
	if len(agents) == 0 {
		h.sendAssistantMessage(context, "暂无可用代理")
		return
	}

	var markdown strings.Builder
	markdown.WriteString("| 代理名称 | 代理描述 |\n")
	markdown.WriteString("|----------|----------|\n")

	for _, agent := range agents {
		name := agent.Name
		if name == "" {
			name = "未命名"
		}
		description := agent.Describe
		if description == "" {
			description = "无描述"
		}
		if len(description) > 100 {
			description = description[:100] + "..."
		}
		markdown.WriteString(fmt.Sprintf("| %s | %s |\n", name, description))
	}

	h.sendAssistantMessage(context, markdown.String())
}

// handleExecuteCommand 处理 /execute 命令
func (h *CommandMessageHandle) handleExecuteCommand(message string, context interfaces.IAgentBuildMessageContext) {
	commandContent := strings.TrimSpace(message[9:])

	firstSpaceIndex := strings.Index(commandContent, " ")

	var toolName string
	var argsString string

	if firstSpaceIndex == -1 {
		toolName = commandContent
		argsString = "{}"
	} else {
		toolName = commandContent[:firstSpaceIndex]
		argsString = strings.TrimSpace(commandContent[firstSpaceIndex+1:])
	}

	if toolName == "" {
		h.sendAssistantMessage(context, "请指定要执行的工具名称\n用法: /execute <toolName> <args>")
		return
	}

	if h.logger != nil {
		h.logger.Info(fmt.Sprintf("执行工具: %s, 参数: %s", toolName, argsString))
	}

	var argsObject map[string]interface{}
	if err := json.Unmarshal([]byte(argsString), &argsObject); err != nil {
		h.sendAssistantMessage(context, fmt.Sprintf("参数解析失败: %v", err))
		return
	}

	result, err := context.CallTool(nil, toolName, "1111", argsObject)
	if err != nil {
		if h.logger != nil {
			h.logger.Error(fmt.Sprintf("工具执行失败: %v", err))
		}
		h.sendAssistantMessage(context, err.Error())
		return
	}

	var markdown strings.Builder
	markdown.WriteString("## 工具执行结果\n\n")
	markdown.WriteString(fmt.Sprintf("**工具名称:** %s\n\n", toolName))
	markdown.WriteString(fmt.Sprintf("**执行参数:** %s\n\n", argsString))
	markdown.WriteString(fmt.Sprintf("**执行结果:**\n\n```\n%s\n```", result))

	h.sendAssistantMessage(context, markdown.String())
}
