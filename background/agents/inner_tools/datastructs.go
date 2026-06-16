package inner_tools

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
)

// ToolHandler 工具处理函数类型
type ToolHandler func(context *interfaces.ToolCallContext, args map[string]interface{}) (interface{}, error)

// 内置工具库固定 UUID
const (
	ToolLibraryIdFileOperator  = "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
	ToolLibraryIdFiles         = "b2c3d4e5-f6a7-8901-bcde-f12345678901"
	ToolLibraryIdPlan          = "c3d4e5f6-a7b8-9012-cdef-123456789012"
	ToolLibraryIdEnvManager    = "d4e5f6a7-b8c9-0123-defa-234567890123"
	ToolLibraryIdStaticPage    = "e5f6a7b8-c9d0-1234-efab-345678901234"
	ToolLibraryIdCronTask      = "f6a7b8c9-d0e1-2345-fabc-456789012345"
	ToolLibraryIdAgentSkills   = "a7b8c9d0-e1f2-3456-abcd-567890123456"
)

// SimpleToolsLibrary 通用工具库实现
type SimpleToolsLibrary struct {
	id               string
	name             string
	describe         string
	toolsLibraryType interfaces.ToolsLibraryType
	tools            []interfaces.ITools
	handlers         map[string]ToolHandler
}

// NewSimpleToolsLibrary 创建通用工具库
// id: 工具库唯一标识（内置工具使用固定 UUID）
// name: 工具库名称
// describe: 工具库描述
// tools: 工具列表
// handlers: 工具处理函数映射
func NewSimpleToolsLibrary(
	id string,
	name string,
	describe string,
	tools []interfaces.ITools,
	handlers map[string]ToolHandler,
) *SimpleToolsLibrary {
	return &SimpleToolsLibrary{
		id:               id,
		name:             name,
		describe:         describe,
		toolsLibraryType: interfaces.ToolsLibraryTypeSystem,
		tools:            tools,
		handlers:         handlers,
	}
}

// GetId 获取工具库 ID
func (l *SimpleToolsLibrary) GetId() string {
	return l.id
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

// Fork 分叉工具库（创建一个新的工具库实例，使用提供的环境变量）
func (l *SimpleToolsLibrary) Fork(envs map[string]string) (interfaces.IToolsLibrary, error) {
	// 简单工具库不支持分叉，返回自身
	return l, nil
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
