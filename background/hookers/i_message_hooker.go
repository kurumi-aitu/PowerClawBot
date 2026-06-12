package hookers

// IMessageHooker 消息钩子接口
type IMessageHooker interface {
	// GetId 获取钩子标识
	GetId() string

	// GetHookType 获取钩子类型（grpc/goPlugin/webhook）
	GetHookType() string

	// GetName 获取钩子名称
	GetName() string

	// GetReady 获取钩子是否已准备就绪
	GetReady() bool

	// GetHookPoints 获取钩子作用点
	GetHookPoints() []string

	// Start 启动钩子（启动子程序）
	Start() error

	// Restart 重启钩子（重启子程序）
	Restart() error

	// Stop 停止钩子（停止子程序、断开连接）
	Stop()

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
