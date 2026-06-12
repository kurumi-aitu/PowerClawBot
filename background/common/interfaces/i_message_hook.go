package interfaces

// IHookManager 钩子管理器接口
type IMessageHookManager interface {
	// Initialize 初始化钩子管理器
	Initialize() error

	// Shutdown 停止所有钩子（kill 子进程、断开连接）
	Shutdown()

	// BeforeSessionMessage SessionMessage 运行前钩子
	// 返回 error 则中断执行，直接将错误返回给调用方
	BeforeSessionMessage(context *IUserWorkflowSessionContext, message string) error

	// AfterSessionMessage SessionMessage 运行后钩子
	// fire-and-forget，并行执行，无需返回值
	AfterSessionMessage(context *IUserWorkflowSessionContext)

	// BeforeTool 工具调用前钩子
	// 返回 error 则跳过正常工具调用，直接设置工具结果为错误内容，标记调用失败
	BeforeTool(context *IUserWorkflowSessionContext, toolContext *ToolCallContext, args *map[string]interface{}) error

	// AfterTool 工具调用后钩子
	// fire-and-forget，并行执行，无需返回值
	AfterTool(context *IUserWorkflowSessionContext, toolContext *ToolCallContext, result string)
}
