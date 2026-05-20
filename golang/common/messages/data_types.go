package messages

// IParamInfo 工具参数信息
type IParamInfo struct {
	// 参数名称
	Name string `json:"name"`
	// 参数类型
	Type string `json:"type"` // 'string' | 'number' | 'boolean' | 'array' | 'object'
	// 参数描述
	Description string `json:"description"`
	// 是否必填
	Required bool `json:"required"`
	// 默认值
	Default interface{} `json:"default,omitempty"`
	// 可选值
	Enum []string `json:"enum,omitempty"`
}

// AgentUseModel 智能体使用模型信息
type AgentUseModel struct {
	// 模型ID
	Id string `json:"id"`
	// 温度
	Temperature *float64 `json:"temperature,omitempty"`
}

// CallUsage 调用使用情况
type CallUsage struct {
	// 总调用次数
	Totals int `json:"totals"`
	// 工具调用统计
	Success map[string]int `json:"success"`
	// 工具调用失败统计
	Fail map[string]int `json:"fail"`
}

// NewCallUsage 创建调用使用情况
func NewCallUsage() CallUsage {
	return CallUsage{
		Totals:  0,
		Success: make(map[string]int),
		Fail:    make(map[string]int),
	}
}

// AddSuccess 添加成功调用
func (cu *CallUsage) AddSuccess(callName string) {
	cu.Success[callName]++
	cu.Totals++
}

// AddFail 添加失败调用
func (cu *CallUsage) AddFail(callName string) {
	cu.Fail[callName]++
	cu.Totals++
}

// ToolCallContext 工具调用上下文
type ToolCallContext struct {
	// 工具名称
	ToolName string `json:"toolName"`
	// 工具调用ID
	ToolCallId string `json:"toolCallId"`
	// 执行堆栈（指针类型，使工具内部修改能传播回调用方）
	Stacks *[]IWorkflowStack `json:"stacks"`
}

// WorkflowContextHistoryHeader 工作流上下文历史记录头
type WorkflowContextHistoryHeader struct {
	// 会话ID
	SessionId string `json:"sessionId"`
	// 用户名
	Username string `json:"username"`
	// 创建时间
	Timestamp int64 `json:"timestamp"`
	// 会话标题
	Title string `json:"title,omitempty"`
}
