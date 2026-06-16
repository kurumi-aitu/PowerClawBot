package agents

import (
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/agents/inner_tools"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"power-claw-bot/common/utils"
	"time"
)

// readTools 读取操作的工具名称列表
var readTools = []string{
	"read",       // 文件读取
	"grep",       // 内容搜索
	"glob",       // 文件模式匹配
	"lsDir",      // 列出目录
	"pathExists", // 判断路径是否存在
}

// NewPlanToolLibrary 创建计划工具库
// 提供 plan 工具，用于生成任务计划并保存为 markdown 文件
func NewPlanToolLibrary() interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 1)
	handlers := make(map[string]inner_tools.ToolHandler)

	// plan 工具：生成任务计划
	tools = append(tools, interfaces.ITools{
		Name:     "plan",
		Describe: "生成任务计划。根据目标生成一个结构化的 todo 列表，并保存为 markdown 文件。",
		Params: []messages.IParamInfo{
			{Name: "goal", Type: "string", Description: "计划的目标，即针对什么内容做具体的什么计划", Required: true},
			{Name: "inheritMemory", Type: "boolean", Description: "是否继承当前智能体的记忆上下文", Required: false, Default: false},
		},
	})
	handlers["plan"] = handlePlan

	lib := inner_tools.NewSimpleToolsLibrary(inner_tools.ToolLibraryIdPlan, "planToolLibrary", "计划工具库，提供任务计划生成功能", tools, handlers)
	// 绑定工具库引用
	for i := range lib.GetTools() {
		tools[i].ToolLibrary = lib
	}
	return lib
}

// handlePlan 处理 plan 工具调用
// 根据目标生成任务计划，并保存为 markdown 文件
func handlePlan(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	// 获取参数
	goal, _, err := inner_tools.GetArg[string](args, "goal", true, "")
	if err != nil {
		return nil, err
	}
	inheritMemory, _, _ := inner_tools.GetArg[bool](args, "inheritMemory", false, false)

	// 获取工作空间目录
	workspaceDir := context.Context.GetWorkspaceDir()
	if workspaceDir == "" {
		return map[string]interface{}{
			"success": false,
			"message": "无法获取工作空间目录",
		}, nil
	}

	// 构建系统提示词
	systemPrompt := `你是一个专业的任务规划助手。请根据用户提供的目标，生成一个清晰、可执行的任务计划。

要求：
1. 输出格式必须是 markdown 的 todo 列表
2. 每个任务项以 "- [ ] " 开头
3. 任务应该具体、可执行、有逻辑顺序
4. 任务数量控制在 3-10 个之间
5. 只输出 todo 列表，不要有任何其他解释说明

示例格式：
- [ ] 任务1：具体描述
- [ ] 任务2：具体描述
- [ ] 任务3：具体描述`

	// 构建用户提示词
	prompt := fmt.Sprintf("请为以下目标生成一个详细的任务计划：\n\n%s", goal)

	// 根据是否继承记忆选择不同的上下文
	var agentCtx interfaces.IAgentBuildMessageContext
	if inheritMemory {
		// 继承当前智能体的上下文
		agentCtx = context.Context.ForkContext()
	} else {
		// 创建一个空的上下文
		agentCtx = context.Context.ForkEmptyContext()
	}

	// 设置智能体（带读取工具）
	agentCtx.SetAgent(&messages.Agent{
		IsFake:               false,
		IsEnableLoadAgentDoc: false,
		Name:                 "PlanGenerator",
		Describe:             "任务计划生成助手",
		SystemPrompt:         systemPrompt,
		IsEnabled:            true,
		Temperature:          1,
		Tools:                readTools,
	})

	agentCtx.AppendMessage(messages.NewUserMessage(prompt, agentCtx.GetAgent().Name, nil))

	// 调用 FakeAgentToAsk 生成计划
	planContent, err := utils.RunAgentToAsk(agentCtx)
	if err != nil {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("生成计划失败: %s", err),
		}, nil
	}

	// 生成文件名：计划-<yyyy-MM-dd HH_mm_ss>.md
	timestamp := time.Now().Format("2006-01-02 15_04_05")
	fileName := fmt.Sprintf("计划-%s.md", timestamp)
	filePath := filepath.Join(workspaceDir, fileName)

	// 构建完整的 markdown 内容
	fullContent := fmt.Sprintf("# 计划：%s\n\n生成时间：%s\n\n## 任务列表\n\n%s\n",
		goal,
		time.Now().Format("2006-01-02 15:04:05"),
		planContent)

	// 写入文件
	if err := os.WriteFile(filePath, []byte(fullContent), 0644); err != nil {
		return map[string]interface{}{
			"success": false,
			"message": fmt.Sprintf("保存计划文件失败: %s", err),
		}, nil
	}

	// 返回相对路径
	relPath, err := filepath.Rel(workspaceDir, filePath)
	if err != nil {
		relPath = fileName
	}

	return map[string]interface{}{
		"success":  true,
		"message":  "计划生成成功",
		"filePath": relPath,
		"plan":     planContent,
	}, nil
}
