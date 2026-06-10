package hookers

type IHooker interface {

	// BeforeSessionMessage SessionMessage 运行前钩子
	// 返回 error 则中断执行，直接将错误返回给调用方
	BeforeSessionMessage(context *UserSessionContext) error

	// AfterSessionMessage SessionMessage 运行后钩子
	// fire-and-forget，并行执行，无需返回值
	AfterSessionMessage(context *UserSessionContext)

	// BeforeTool 工具调用前钩子
	// 返回 error 则跳过正常工具调用，直接设置工具结果为错误内容，标记调用失败
	BeforeTool(toolContext *HookToolCallContext) error

	// AfterTool 工具调用后钩子
	// fire-and-forget，并行执行，无需返回值
	AfterTool(toolContext *HookToolCallContext, result string)
}
