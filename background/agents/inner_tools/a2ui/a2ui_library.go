package a2ui

import (
	"encoding/json"
	"fmt"
	"power-claw-bot/agents/inner_tools"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	"strings"
)

const (
	// ToolLibraryIdA2UI A2UI 工具库 ID
	ToolLibraryIdA2UI = "b8c9d0e1-f2a3-4567-abcd-678901234567"

	// A2UIVersion A2UI 协议版本
	A2UIVersion = "v0.9"

	// A2UICatalogId 默认目录 ID
	A2UICatalogId = "https://a2ui.org/specification/v0_9/basic_catalog.json"

	A2UI_CreateSurface    = "a2ui_createSurface"
	A2UI_UpdateComponents = "a2ui_updateComponents"
	A2UI_UpdateData       = "a2ui_updateData"
	A2UI_DeleteSurface    = "a2ui_deleteSurface"
)

// makeTool 创建工具实例（内部辅助函数）
func makeTool(name string, describe string, params []messages.IParamInfo, library interfaces.IToolsLibrary) interfaces.ITools {
	return interfaces.ITools{
		Name:        name,
		Describe:    describe,
		Params:      params,
		ToolLibrary: library,
	}
}

// NewA2UIToolsLibrary 创建 A2UI 工具库
// 通过消息通道发送 A2UI 事件，由前端处理实际的 Surface 管理
func NewA2UIToolsLibrary(messageMiddleware interfaces.IMessageOrientedMiddleware) interfaces.IToolsLibrary {
	tools := make([]interfaces.ITools, 0, 4)
	handlers := make(map[string]inner_tools.ToolHandler)

	// 1. createSurface - 创建新的 UI Surface
	tools = append(tools, makeTool(
		"createSurface",
		"创建一个新的 UI Surface（界面）。必须先创建 Surface 才能添加组件和数据。",
		[]messages.IParamInfo{
			{Name: "surfaceId", Type: "string", Description: "Surface 唯一标识（如 'main'）", Required: true},
		}, nil,
	))
	handlers["createSurface"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		surfaceId, _, err := inner_tools.GetArg[string](args, "surfaceId", true, "")
		if err != nil {
			return nil, err
		}
		if surfaceId == "" {
			return nil, fmt.Errorf("surfaceId 不能为空")
		}

		// 构建 A2UI 消息
		a2uiMessage := map[string]interface{}{
			"version": A2UIVersion,
			"createSurface": map[string]interface{}{
				"surfaceId": surfaceId,
				"catalogId": A2UICatalogId,
			},
		}

		// 验证并发送事件
		if err := validateAndSendEvent(messageMiddleware, context, A2UI_CreateSurface, a2uiMessage); err != nil {
			return nil, err
		}

		return map[string]interface{}{
			"success":   true,
			"message":   fmt.Sprintf("Surface '%s' 已创建", surfaceId),
			"surfaceId": surfaceId,
		}, nil
	}

	// 2. updateComponents - 更新 Surface 的组件列表
	tools = append(tools, makeTool(
		"updateComponents",
		"更新指定 Surface 的组件列表。组件采用扁平化结构（邻接表），通过 id 引用子组件。",
		[]messages.IParamInfo{
			{Name: "surfaceId", Type: "string", Description: "目标 Surface 的 ID", Required: true},
			{
				Name:        "components",
				Type:        "array",
				Description: "组件列表，每个组件必须有 id 和 component 字段。第一个 updateComponents 必须包含 id 为 'root' 的组件",
				Required:    true,
			},
		}, nil,
	))
	handlers["updateComponents"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		surfaceId, _, err := inner_tools.GetArg[string](args, "surfaceId", true, "")
		if err != nil {
			return nil, err
		}

		components, err := parseAndValidateComponents(args["components"])
		if err != nil {
			return nil, err
		}

		// 构建 A2UI 消息
		a2uiMessage := map[string]interface{}{
			"version": A2UIVersion,
			"updateComponents": map[string]interface{}{
				"surfaceId":  surfaceId,
				"components": components,
			},
		}

		// 验证并发送事件
		if err := validateAndSendEvent(messageMiddleware, context, A2UI_UpdateComponents, a2uiMessage); err != nil {
			return nil, err
		}

		return map[string]interface{}{
			"success":        true,
			"message":        fmt.Sprintf("Surface '%s' 组件已更新，共 %d 个组件", surfaceId, len(components)),
			"componentCount": len(components),
		}, nil
	}

	// 3. updateDataModel - 更新 Surface 的数据模型
	tools = append(tools, makeTool(
		"updateDataModel",
		"更新指定 Surface 的数据模型。用于设置组件绑定的数据值。",
		[]messages.IParamInfo{
			{Name: "surfaceId", Type: "string", Description: "目标 Surface 的 ID", Required: true},
			{Name: "path", Type: "string", Description: "数据路径（JSON Pointer 格式，如 '/form/email'），默认为 '/'", Required: false, Default: "/"},
			{Name: "value", Type: "string", Description: "要设置的值（JSON 格式字符串，如 '\"hello\"'、'123'、'{\"key\":\"val\"}'、'[1,2,3]'）", Required: false},
		}, nil,
	))
	handlers["updateDataModel"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		surfaceId, _, err := inner_tools.GetArg[string](args, "surfaceId", true, "")
		if err != nil {
			return nil, err
		}

		path, _, _ := inner_tools.GetArg[string](args, "path", false, "/")

		// 构建 A2UI 消息
		updateDataModel := map[string]interface{}{
			"surfaceId": surfaceId,
		}
		if path != "" && path != "/" {
			updateDataModel["path"] = path
		}
		if valueStr, exists := args["value"]; exists {
			// 将 JSON 字符串解析为实际值
			var value any
			if str, ok := valueStr.(string); ok {
				if err := json.Unmarshal([]byte(str), &value); err != nil {
					// 解析失败时作为普通字符串处理
					value = str
				}
			} else {
				value = valueStr
			}
			updateDataModel["value"] = value
		}

		a2uiMessage := map[string]interface{}{
			"version":         A2UIVersion,
			"updateDataModel": updateDataModel,
		}

		// 验证并发送事件
		if err := validateAndSendEvent(messageMiddleware, context, A2UI_UpdateData, a2uiMessage); err != nil {
			return nil, err
		}

		return map[string]interface{}{
			"success":  true,
			"message":  fmt.Sprintf("Surface '%s' 数据模型已更新", surfaceId),
			"path":     path,
			"hasValue": args["value"] != nil,
		}, nil
	}

	// 4. deleteSurface - 删除 Surface
	tools = append(tools, makeTool(
		"deleteSurface",
		"删除指定的 UI Surface，释放相关资源。",
		[]messages.IParamInfo{
			{Name: "surfaceId", Type: "string", Description: "要删除的 Surface ID", Required: true},
		}, nil,
	))
	handlers["deleteSurface"] = func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
		surfaceId, _, err := inner_tools.GetArg[string](args, "surfaceId", true, "")
		if err != nil {
			return nil, err
		}

		// 构建 A2UI 消息
		a2uiMessage := map[string]interface{}{
			"version": A2UIVersion,
			"deleteSurface": map[string]interface{}{
				"surfaceId": surfaceId,
			},
		}

		// 验证并发送事件
		if err := validateAndSendEvent(messageMiddleware, context, A2UI_DeleteSurface, a2uiMessage); err != nil {
			return nil, err
		}

		return map[string]interface{}{
			"success":   true,
			"message":   fmt.Sprintf("Surface '%s' 已删除", surfaceId),
			"surfaceId": surfaceId,
		}, nil
	}

	lib := inner_tools.NewSimpleToolsLibrary(ToolLibraryIdA2UI, "a2uiToolsLibrary", "A2UI 工具库，提供 UI Surface 的创建、更新和管理能力", tools, handlers)
	toolsList := lib.GetTools()
	for i := range toolsList {
		toolsList[i].ToolLibrary = lib
	}
	return lib
}

// validateAndSendEvent 验证 A2UI 消息格式并发送事件
func validateAndSendEvent(
	messageMiddleware interfaces.IMessageOrientedMiddleware,
	context *interfaces.ToolCallContext,
	eventName string,
	a2uiMessage map[string]interface{},
) error {
	// 验证消息格式
	if err := validateA2UIMessage(a2uiMessage); err != nil {
		return fmt.Errorf("A2UI 消息格式验证失败: %w", err)
	}

	// 发送事件
	userSessionContext := context.Context.GetUserSessionContext()
	sessionId := userSessionContext.GetSessionId()
	messageMiddleware.SendSpecialEvent(sessionId, nil, eventName, a2uiMessage)

	return nil
}

// validateA2UIMessage 验证 A2UI 消息格式
func validateA2UIMessage(message map[string]interface{}) error {
	// 检查 version 字段
	version, ok := message["version"].(string)
	if !ok || version != A2UIVersion {
		return fmt.Errorf("消息必须包含 'version': '%s'", A2UIVersion)
	}

	// 检查是否有且只有一个操作类型
	operationCount := 0
	operations := []string{"createSurface", "updateComponents", "updateDataModel", "deleteSurface"}
	for _, op := range operations {
		if _, exists := message[op]; exists {
			operationCount++
		}
	}
	if operationCount != 1 {
		return fmt.Errorf("消息必须包含且仅包含一个操作类型: %s", strings.Join(operations, ", "))
	}

	// 验证具体操作格式
	if createSurface, ok := message["createSurface"].(map[string]interface{}); ok {
		return validateCreateSurface(createSurface)
	}
	if updateComponents, ok := message["updateComponents"].(map[string]interface{}); ok {
		return validateUpdateComponents(updateComponents)
	}
	if updateDataModel, ok := message["updateDataModel"].(map[string]interface{}); ok {
		return validateUpdateDataModel(updateDataModel)
	}
	if deleteSurface, ok := message["deleteSurface"].(map[string]interface{}); ok {
		return validateDeleteSurface(deleteSurface)
	}

	return nil
}

// validateCreateSurface 验证 createSurface 消息
func validateCreateSurface(data map[string]interface{}) error {
	surfaceId, ok := data["surfaceId"].(string)
	if !ok || surfaceId == "" {
		return fmt.Errorf("createSurface 必须包含非空的 surfaceId")
	}
	return nil
}

// validateUpdateComponents 验证 updateComponents 消息
func validateUpdateComponents(data map[string]interface{}) error {
	surfaceId, ok := data["surfaceId"].(string)
	if !ok || surfaceId == "" {
		return fmt.Errorf("updateComponents 必须包含非空的 surfaceId")
	}

	components, ok := data["components"].([]interface{})
	if !ok || len(components) == 0 {
		return fmt.Errorf("updateComponents 必须包含非空的 components 数组")
	}

	// 验证每个组件必须有 id 和 component 字段
	for i, comp := range components {
		compMap, ok := comp.(map[string]interface{})
		if !ok {
			return fmt.Errorf("components[%d] 必须是对象", i)
		}
		if _, hasID := compMap["id"]; !hasID {
			return fmt.Errorf("components[%d] 必须包含 'id' 字段", i)
		}
		if _, hasComponent := compMap["component"]; !hasComponent {
			return fmt.Errorf("components[%d] 必须包含 'component' 字段", i)
		}
	}

	return nil
}

// validateUpdateDataModel 验证 updateDataModel 消息
func validateUpdateDataModel(data map[string]interface{}) error {
	surfaceId, ok := data["surfaceId"].(string)
	if !ok || surfaceId == "" {
		return fmt.Errorf("updateDataModel 必须包含非空的 surfaceId")
	}

	// path 和 value 至少要有一个
	_, hasPath := data["path"]
	_, hasValue := data["value"]
	if !hasPath && !hasValue {
		return fmt.Errorf("updateDataModel 必须包含 'path' 或 'value' 字段")
	}

	return nil
}

// validateDeleteSurface 验证 deleteSurface 消息
func validateDeleteSurface(data map[string]interface{}) error {
	surfaceId, ok := data["surfaceId"].(string)
	if !ok || surfaceId == "" {
		return fmt.Errorf("deleteSurface 必须包含非空的 surfaceId")
	}
	return nil
}

// parseAndValidateComponents 解析并验证组件列表
func parseAndValidateComponents(v interface{}) ([]interface{}, error) {
	if v == nil {
		return nil, fmt.Errorf("components 不能为 nil")
	}

	arr, ok := v.([]interface{})
	if !ok {
		return nil, fmt.Errorf("components 必须是数组")
	}

	if len(arr) == 0 {
		return nil, fmt.Errorf("components 不能为空")
	}

	// 验证每个组件
	ids := make(map[string]bool)
	for i, comp := range arr {
		compMap, ok := comp.(map[string]interface{})
		if !ok {
			return nil, fmt.Errorf("components[%d] 必须是对象", i)
		}

		// 检查 id
		id, hasID := compMap["id"].(string)
		if !hasID || id == "" {
			return nil, fmt.Errorf("components[%d] 必须包含非空的 'id' 字段", i)
		}
		if ids[id] {
			return nil, fmt.Errorf("组件 id '%s' 重复", id)
		}
		ids[id] = true

		// 检查 component
		componentType, hasComponent := compMap["component"].(string)
		if !hasComponent || componentType == "" {
			return nil, fmt.Errorf("components[%d] 必须包含非空的 'component' 字段", i)
		}

		// 验证组件类型是否在目录中
		if !isValidComponentType(componentType) {
			return nil, fmt.Errorf("components[%d] 的 component 类型 '%s' 不在支持的目录中", i, componentType)
		}
	}

	return arr, nil
}

// isValidComponentType 检查组件类型是否在 A2UI 基础目录中
func isValidComponentType(componentType string) bool {
	validTypes := map[string]bool{
		"Button":        true,
		"Card":          true,
		"CheckBox":      true,
		"ChoicePicker":  true,
		"Column":        true,
		"DateTimeInput": true,
		"Divider":       true,
		"Icon":          true,
		"Image":         true,
		"LineChart":     true,
		"List":          true,
		"Loading":       true,
		"Modal":         true,
		"PieChart":      true,
		"RadioGroup":    true,
		"Row":           true,
		"Slider":        true,
		"Tabs":          true,
		"Text":          true,
		"TextField":     true,
	}
	return validTypes[componentType]
}

// validateComponentsJSON 验证组件 JSON 格式（用于更详细的验证）
func validateComponentsJSON(jsonStr string) error {
	var components []interface{}
	if err := json.Unmarshal([]byte(jsonStr), &components); err != nil {
		return fmt.Errorf("无效的 JSON 格式: %w", err)
	}
	_, err := parseAndValidateComponents(components)
	return err
}
