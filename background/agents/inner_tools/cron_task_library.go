package inner_tools

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/robfig/cron/v3"
)

// NewCronTaskToolLibrary 创建定时任务工具库
func NewCronTaskToolLibrary(taskManager interfaces.ITaskManager) interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 7)
	handlers := make(map[string]ToolHandler)

	// 1. 创建定时任务
	tools = append(tools, makeTool(
		"createCronTask",
		"创建一个定时任务，支持周期性任务和单次任务。使用 cron 表达式指定执行时间。",
		[]messages.IParamInfo{
			{Name: "name", Type: "string", Description: "任务名称", Required: true},
			{Name: "content", Type: "string", Description: "任务内容，即要发送给智能体的消息", Required: true},
			{Name: "cron", Type: "string", Description: "cron 表达式，格式：分 时 日 月 周。例如：'0 9 * * *' 表示每天早上9点", Required: true},
			{Name: "once", Type: "boolean", Description: "是否为单次任务（执行一次后自动删除）", Required: true, Default: false},
			{Name: "describe", Type: "string", Description: "任务描述", Required: false, Default: ""},
		}, nil,
	))
	handlers["createCronTask"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		cronExpr, _, err := GetArg[string](args, "cron", true, "")
		if err != nil {
			return nil, err
		}
		taskName, _, err := GetArg[string](args, "name", true, "")
		if err != nil {
			return nil, err
		}
		describe, _, _ := GetArg[string](args, "describe", false, "")
		content, _, err := GetArg[string](args, "content", true, "")
		if err != nil {
			return nil, err
		}
		username := context.Context.GetUserSessionContext().GetUsername()
		if username == "" {
			return map[string]interface{}{"success": false, "message": "无法获取用户信息"}, nil
		}

		once, _, err := GetArg[bool](args, "once", true, false)
		if err != nil {
			return nil, err
		}
		if !once && !strings.Contains(cronExpr, "*") {
			return nil, fmt.Errorf("单次任务必须指定执行时间")
		}

		agentName := ""
		if agent := context.Context.GetAgent(); agent != nil {
			agentName = agent.Name
		}

		task := interfaces.ITask{
			Id:        uuid.New().String(),
			Name:      taskName,
			Describe:  describe,
			Type:      interfaces.TaskTypeCron,
			Content:   content,
			IsEnabled: true,
			Username:  username,
			RunAgentInfo: interfaces.RunAgentInfo{
				Name: agentName,
				Type: interfaces.RunAgentTypeAgent,
			},
			Cron: cronExpr,
			Once: once,
		}

		createdTask, err := taskManager.CreateTask(task)
		if err != nil {
			return nil, err
		}

		return map[string]interface{}{
			"success":       true,
			"message":       "任务创建成功",
			"taskId":        createdTask.Id,
			"taskName":      createdTask.Name,
			"cron":          createdTask.Cron,
			"once":          createdTask.Once,
			"nextExecution": getNextExecutionTime(*createdTask),
		}, nil
	}

	// 2. 查询所有任务
	tools = append(tools, makeTool(
		"listCronTasks",
		"查询当前用户的所有定时任务列表",
		[]messages.IParamInfo{}, nil,
	))
	handlers["listCronTasks"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		username := context.Context.GetUserSessionContext().GetUsername()
		if username == "" {
			return map[string]interface{}{"success": false, "message": "无法获取用户信息"}, nil
		}

		userTasks := taskManager.GetTasks(username)
		taskList := make([]map[string]interface{}, 0, len(userTasks))
		for _, t := range userTasks {
			taskList = append(taskList, map[string]interface{}{
				"id":            t.Id,
				"name":          t.Name,
				"describe":      t.Describe,
				"content":       t.Content,
				"cron":          t.Cron,
				"once":          t.Once,
				"isEnabled":     t.IsEnabled,
				"agentName":     t.RunAgentInfo.Name,
				"nextExecution": getNextExecutionTime(t),
			})
		}

		return map[string]interface{}{
			"success": true,
			"message": fmt.Sprintf("找到 %d 个任务", len(userTasks)),
			"count":   len(userTasks),
			"tasks":   taskList,
		}, nil
	}

	// 3. 查询单个任务
	tools = append(tools, makeTool(
		"getCronTask",
		"根据任务名称查询单个任务的详细信息",
		[]messages.IParamInfo{
			{Name: "taskName", Type: "string", Description: "任务名称", Required: true},
		}, nil,
	))
	handlers["getCronTask"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		taskName, _, err := GetArg[string](args, "taskName", true, "")
		if err != nil {
			return nil, err
		}
		username := context.Context.GetUserSessionContext().GetUsername()
		tasks := taskManager.FindTasksByName(username, taskName, true)
		if len(tasks) == 0 {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("任务不存在: %s", taskName)}, nil
		}
		task := tasks[0]
		return map[string]interface{}{
			"success": true,
			"task": map[string]interface{}{
				"id":            task.Id,
				"name":          task.Name,
				"describe":      task.Describe,
				"content":       task.Content,
				"cron":          task.Cron,
				"once":          task.Once,
				"isEnabled":     task.IsEnabled,
				"agentName":     task.RunAgentInfo.Name,
				"type":          task.Type,
				"nextExecution": getNextExecutionTime(task),
			},
		}, nil
	}

	// 4. 更新任务
	tools = append(tools, makeTool(
		"updateCronTask",
		"更新现有任务的信息，可以修改名称、描述、内容、cron表达式、启用状态等",
		[]messages.IParamInfo{
			{Name: "queryTaskName", Type: "string", Description: "要更新的任务名称", Required: true},
			{Name: "name", Type: "string", Description: "任务名称", Required: false},
			{Name: "describe", Type: "string", Description: "任务描述", Required: false},
			{Name: "content", Type: "string", Description: "任务内容", Required: false},
			{Name: "cron", Type: "string", Description: "cron 表达式", Required: false},
		}, nil,
	))
	handlers["updateCronTask"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		queryTaskName, _, err := GetArg[string](args, "queryTaskName", true, "")
		if err != nil {
			return nil, err
		}
		username := context.Context.GetUserSessionContext().GetUsername()
		tasks := taskManager.FindTasksByName(username, queryTaskName, true)
		if len(tasks) == 0 {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("任务不存在: %s", queryTaskName)}, nil
		}
		existing := tasks[0]
		if existing.Username != username {
			return map[string]interface{}{"success": false, "message": "无权修改该任务"}, nil
		}

		updated := existing
		if v, _, _ := GetArg[string](args, "name", false, ""); v != "" {
			updated.Name = v
		}
		if v, _, _ := GetArg[string](args, "describe", false, ""); v != "" {
			updated.Describe = v
		}
		if v, _, _ := GetArg[string](args, "content", false, ""); v != "" {
			updated.Content = v
		}
		if v, _, _ := GetArg[string](args, "cron", false, ""); v != "" {
			updated.Cron = v
		}

		_, err = taskManager.UpdateTask(username, updated)
		if err != nil {
			return nil, err
		}

		return map[string]interface{}{
			"success":  true,
			"message":  "任务更新成功",
			"taskId":   updated.Id,
			"taskName": updated.Name,
		}, nil
	}

	// 5. 删除任务
	tools = append(tools, makeTool(
		"deleteCronTask",
		"删除指定的定时任务",
		[]messages.IParamInfo{
			{Name: "queryTaskName", Type: "string", Description: "任务名称", Required: true},
		}, nil,
	))
	handlers["deleteCronTask"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		queryTaskName, _, err := GetArg[string](args, "queryTaskName", true, "")
		if err != nil {
			return nil, err
		}
		username := context.Context.GetUserSessionContext().GetUsername()
		tasks := taskManager.FindTasksByName(username, queryTaskName, true)
		if len(tasks) == 0 {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("任务不存在: %s", queryTaskName)}, nil
		}
		task := tasks[0]
		if task.Username != username {
			return map[string]interface{}{"success": false, "message": "无权删除该任务"}, nil
		}

		if err := taskManager.DeleteTask(username, task.Id); err != nil {
			return nil, err
		}

		return map[string]interface{}{
			"success":  true,
			"message":  "任务删除成功",
			"taskName": task.Name,
		}, nil
	}

	// 6. 启用/禁用任务
	tools = append(tools, makeTool(
		"toggleCronTask",
		"启用或禁用指定的定时任务",
		[]messages.IParamInfo{
			{Name: "queryTaskName", Type: "string", Description: "任务名称", Required: true},
			{Name: "enabled", Type: "boolean", Description: "true 为启用，false 为禁用", Required: true},
		}, nil,
	))
	handlers["toggleCronTask"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		queryTaskName, _, err := GetArg[string](args, "queryTaskName", true, "")
		if err != nil {
			return nil, err
		}
		enabled, _, err := GetArg[bool](args, "enabled", true, false)
		if err != nil {
			return nil, err
		}
		username := context.Context.GetUserSessionContext().GetUsername()
		tasks := taskManager.FindTasksByName(username, queryTaskName, true)
		if len(tasks) == 0 {
			return map[string]interface{}{"success": false, "message": fmt.Sprintf("任务不存在: %s", queryTaskName)}, nil
		}
		existing := tasks[0]
		if existing.Username != username {
			return map[string]interface{}{"success": false, "message": "无权修改该任务"}, nil
		}

		existing.IsEnabled = enabled
		_, err = taskManager.UpdateTask(username, existing)
		if err != nil {
			return nil, err
		}

		statusMsg := "启用"
		if !enabled {
			statusMsg = "禁用"
		}
		return map[string]interface{}{
			"success":   true,
			"message":   fmt.Sprintf("任务已%s", statusMsg),
			"taskId":    existing.Id,
			"taskName":  existing.Name,
			"isEnabled": enabled,
		}, nil
	}

	// 7. 搜索任务
	tools = append(tools, makeTool(
		"searchCronTasks",
		"根据关键词搜索定时任务，支持精确匹配和模糊匹配",
		[]messages.IParamInfo{
			{Name: "keyword", Type: "string", Description: "搜索关键词（任务名称或描述）", Required: true},
			{Name: "exact", Type: "boolean", Description: "是否精确匹配，true 为精确匹配，false 为模糊匹配", Required: false, Default: false},
		}, nil,
	))
	handlers["searchCronTasks"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		username := context.Context.GetUserSessionContext().GetUsername()
		if username == "" {
			return map[string]interface{}{"success": false, "message": "无法获取用户信息"}, nil
		}
		keyword, _, err := GetArg[string](args, "keyword", true, "")
		if err != nil {
			return nil, err
		}
		exact, _, _ := GetArg[bool](args, "exact", false, false)

		tasks := taskManager.FindTasksByName(username, keyword, exact)
		taskList := make([]map[string]interface{}, 0, len(tasks))
		for _, t := range tasks {
			taskList = append(taskList, map[string]interface{}{
				"id":            t.Id,
				"name":          t.Name,
				"describe":      t.Describe,
				"content":       t.Content,
				"cron":          t.Cron,
				"once":          t.Once,
				"isEnabled":     t.IsEnabled,
				"agentName":     t.RunAgentInfo.Name,
				"nextExecution": getNextExecutionTime(t),
			})
		}

		matchMode := "模糊匹配"
		if exact {
			matchMode = "精确匹配"
		}

		return map[string]interface{}{
			"success":       true,
			"message":       fmt.Sprintf("找到 %d 个任务", len(tasks)),
			"searchKeyword": keyword,
			"matchMode":     matchMode,
			"count":         len(tasks),
			"tasks":         taskList,
		}, nil
	}

	lib := NewSimpleToolsLibrary(ToolLibraryIdCronTask, "cronTaskToolLibrary", "提供定时任务管理的工具集合，支持创建、查询、更新和删除定时任务", tools, handlers)
	for i := range lib.tools {
		lib.tools[i].ToolLibrary = lib
	}
	return lib
}

// getNextExecutionTime 获取下次执行的具体时刻
func getNextExecutionTime(task interfaces.ITask) string {
	if !task.IsEnabled {
		return "已禁用"
	}
	if task.Once && task.Cron == "" {
		return "单次任务，执行后将自动删除"
	}

	parser := cron.NewParser(cron.Minute | cron.Hour | cron.Dom | cron.Month | cron.Dow | cron.Descriptor)
	schedule, err := parser.Parse(task.Cron)
	if err != nil {
		// 尝试 6 字段（含秒）
		parser = cron.NewParser(cron.Second | cron.Minute | cron.Hour | cron.Dom | cron.Month | cron.Dow | cron.Descriptor)
		schedule, err = parser.Parse(task.Cron)
		if err != nil {
			return getNextExecutionDescription(task.Cron, task.Once)
		}
	}

	next := schedule.Next(time.Now())
	return next.Format("2006-01-02 15:04:05")
}

// getNextExecutionDescription 获取下次执行时间的描述
func getNextExecutionDescription(cronExpression string, once bool) string {
	if once {
		return "单次任务，执行后将自动删除"
	}
	parts := strings.Fields(cronExpression)
	if len(parts) != 5 {
		return "按 cron 表达式周期执行"
	}
	minute, hour, day, month, weekday := parts[0], parts[1], parts[2], parts[3], parts[4]

	if minute == "*" && hour == "*" {
		return "每分钟执行"
	}
	if hour == "*" && day == "*" && month == "*" && weekday == "*" {
		return fmt.Sprintf("每小时的第 %s 分钟执行", minute)
	}
	if day == "*" && month == "*" && weekday == "*" {
		return fmt.Sprintf("每天 %s:%s 执行", hour, minute)
	}
	if month == "*" && weekday != "*" {
		return fmt.Sprintf("每周%s %s:%s 执行", getWeekdayName(weekday), hour, minute)
	}
	return "按 cron 表达式周期执行"
}

// getWeekdayName 获取星期名称
func getWeekdayName(weekday string) string {
	names := map[string]string{
		"0": "日", "1": "一", "2": "二", "3": "三",
		"4": "四", "5": "五", "6": "六", "7": "日",
	}
	if name, ok := names[weekday]; ok {
		return name
	}
	return weekday
}
