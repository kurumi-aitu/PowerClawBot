# Hooker 修改计划

## 服务端总体框架设计

> `i_tenant_hooker` 的设计：
``` golang
type ITenantHooker interface {
    // GetId 获取钩子标识
    GetId() string

    // GetHookType 获取钩子类型
    GetHookType() string

    // GetName 获取钩子名称
    GetName() string

    // GetReady 获取钩子是否已准备就绪
    GetReady() bool

    // GetHookPoints 获取钩子作用点
    GetHookPoints() []string

    // Start 启动钩子
    Start() error

    // Restart 重启钩子
    Restart() error

    // Authenticate 通过 `token` 去租户系统进行认证，返回用户信息
	Authenticate(token string, userInfo IUser) (IUser, error)
}
```

> `tenant_grpc_hooker` 针对于 `i_tenant_hooker` 进行实现
``` golang
type TenantGrpcHooker struct {
    Id string `json:"id"`
    HookType string `json:"hookType"`
    Name string `json:"name"`
    Ready bool `json:"ready"`
    HookPoints []string `json:"hookPoints"`
    Process Process `json:"process"`
    Command string `json:"command"`
    
    Conn *grpc.ClientConn
}

// GetId 获取钩子标识
func (h *TenantGrpcHooker) GetId() string {
    return h.Id
}

// GetHookType 获取钩子类型
func (h *TenantGrpcHooker) GetHookType() string {
    return h.HookType
}

// GetName 获取钩子名称
func (h *TenantGrpcHooker) GetName() string {
    return h.Name
}

// GetReady 获取钩子是否已准备就绪
func (h *TenantGrpcHooker) GetReady() bool {
    return h.Ready
}

func (h *TenantGrpcHooker) Authenticate(token string, userInfo IUser) (IUser, error) {
    // todo 根据现有的实现
}

// SetConn 设置连接对象
func (h *TenantGrpcHooker) SetConn(conn *grpc.ClientConn) {
    h.Conn = conn
}
```

> `i_message_hooker` 的设计：
``` golang
type IMessageHooker interface {
    // GetId 获取钩子标识
    GetId() string

    // GetHookType 获取钩子类型
    GetHookType() string

    // GetName 获取钩子名称
    GetName() string

    // GetReady 获取钩子是否已准备就绪
    GetReady() bool

    // GetHookPoints 获取钩子作用点
    GetHookPoints() []string

    // Start 启动钩子
    Start() error

    // Restart 重启钩子
    Restart() error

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
```

> `message_grpc_hooker` 针对于 `i_message_hooker` 进行实现
``` golang
type MessageGrpcHooker struct {
    Id string `json:"id"`
    HookType string `json:"hookType"`
    Name string `json:"name"`
    Ready bool `json:"ready"`
    HookPoints []string `json:"hookPoints"`
    Process Process `json:"process"`
    Command string `json:"command"`
    
    Conn *grpc.ClientConn
}

// 实现部分参考现有的 `background\hookers\message_grpc_hook.go` 文件
```


> `tenant_hook_manager` 实现 `@background\common\interfaces\i_tenant_hook_manager.go`
> `message_hook_manager` 实现 `@background\common\interfaces\i_message_hook_manager.go`
## 各自 `manager` 的执行逻辑大体如下 : 
1. 扫描 `config.rootDir / hooks / <hookType> / <hookerName> / hook.yaml` 文件
2. 获取其中 `id`, `hookType`, `name`, `enable`, `describe`, `hookPoints`, `command` 字段
3. 暂时只考虑 `grpc` hookType 的实现
4. 组合配置信息，通过 `hooker_factory` 工具库创建对应实例. 
5. `hooker_factory` 作为工具库，提供 `CreateMessageHooker(reg)` 和 `CreateTenantHooker(reg)` 方法，根据 `hookType` 创建对应的 `GrpcHooker` 实例. 创建完成后调用对应的 `Start` 方法启动钩子, `grpc` 的 `Start` 实现中使用 `Command` 字段启动子程序.
6. `hooker_server` 接收到 `客户端的流式 Register 连接` 后，需要通过流式通信获取客户端的 `Id` 和 `HookType`，并根据 `HookType` + `Id`的方式从 `tenant_hook_manager` 或者 `message_hook_manager` 中获取对应的 `hooker` 实例, 并且判断类型是否是 `GRPC` 的实现类，如果是则转换类型调用对应的 `SetConn` 方法设置连接对象. 设置成功后设置 `Ready` 为 `true`. 然后监控这个链接对象如果断开链接则设置 `Ready` 为 `false` 尝试重启进程来修复链接。
7. 只注册 `tenant_hook_manager` 和 `message_hook_manager` 到 `ore` 容器中.
8. `hooker_server` 作为全局单例对象维护在2个 `manager` 中当作共享资源.

## hooker 模块

- 各个模块的 main.go 文件需要在当前模块的根目录下.
- 业务逻辑保持不变.
