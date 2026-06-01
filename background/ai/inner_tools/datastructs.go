package inner_tools

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
)

// ToolHandler 工具处理函数类型
type ToolHandler func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error)

// SimpleToolsLibrary 通用工具库实现
type SimpleToolsLibrary struct {
	name             string
	describe         string
	toolsLibraryType interfaces.ToolsLibraryType
	tools            []interfaces.ITools
	handlers         map[string]ToolHandler
}

// NewSimpleToolsLibrary 创建通用工具库
func NewSimpleToolsLibrary(
	name string,
	describe string,
	tools []interfaces.ITools,
	handlers map[string]ToolHandler,
) *SimpleToolsLibrary {
	return &SimpleToolsLibrary{
		name:             name,
		describe:         describe,
		toolsLibraryType: interfaces.ToolsLibraryTypeSystem,
		tools:            tools,
		handlers:         handlers,
	}
}

// GetName 获取工具库名称
func (l *SimpleToolsLibrary) GetName() string {
	return l.name
}

// GetDescribe 获取工具库描述
func (l *SimpleToolsLibrary) GetDescribe() string {
	return l.describe
}

// GetTools 获取工具列表
func (l *SimpleToolsLibrary) GetTools() []interfaces.ITools {
	return l.tools
}

// GetToolsLibraryType 获取工具库类型
func (l *SimpleToolsLibrary) GetToolsLibraryType() interfaces.ToolsLibraryType {
	return l.toolsLibraryType
}

// Call 调用工具
func (l *SimpleToolsLibrary) Call(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error) {
	handler, ok := l.handlers[context.ToolName]
	if !ok {
		return nil, fmt.Errorf("工具未找到: %s", context.ToolName)
	}
	return handler(context, args)
}

// makeTool 创建工具实例
func makeTool(name string, describe string, params []messages.IParamInfo, library interfaces.IToolsLibrary) interfaces.ITools {
	return interfaces.ITools{
		Name:        name,
		Describe:    describe,
		Params:      params,
		ToolLibrary: library,
	}
}
