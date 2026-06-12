package hookers

import (
	"power-claw-bot/common/messages"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

// HookTriggerType 钩子触发点类型
type HookTriggerType string

const (
	// HookTriggerBeforeSessionMessage SessionMessage 运行之前（返回错误则中断执行）
	HookTriggerBeforeSessionMessage HookTriggerType = "before_session_message"
	// HookTriggerAfterSessionMessage SessionMessage 运行结束（fire-and-forget，并行执行）
	HookTriggerAfterSessionMessage HookTriggerType = "after_session_message"
	// HookTriggerBeforeTool 工具调用之前（返回错误则跳过调用，设置结果为错误内容）
	HookTriggerBeforeTool HookTriggerType = "before_tool"
	// HookTriggerAfterTool 工具调用之后（fire-and-forget，并行执行）
	HookTriggerAfterTool HookTriggerType = "after_tool"
)

// HookCategory 钩子分类（用于区分消息钩子和租户钩子）
type HookCategory string

const (
	// HookCategoryMessage 消息钩子
	HookCategoryMessage HookCategory = "message"
	// HookCategoryTenant 租户钩子
	HookCategoryTenant HookCategory = "tenant"
)

// HookType 钩子类型
type HookType string

const (
	// HookTypeGoPlugin Go 插件类型
	HookTypeGoPlugin HookType = "goPlugin"
	// HookTypeGrpc gRPC 服务类型
	HookTypeGrpc HookType = "grpc"
	// HookTypeWebhook Webhook 回调类型
	HookTypeWebhook HookType = "webhook"
)

// HookConfig 钩子配置（从 hook.yaml 加载）
type HookConfig struct {
	// Id 钩子唯一标识（必需）
	Id string `yaml:"id"`
	// Name 钩子名称
	Name string `yaml:"name"`
	// Describe 钩子描述
	Describe string `yaml:"describe"`
	// HookCategory 钩子分类（message 或 tenant）
	HookCategory HookCategory `yaml:"hookCategory"`
	// HookType 钩子类型
	HookType HookType `yaml:"hookType"`
	// HookPoints 触发点列表
	HookPoints []HookTriggerType `yaml:"hookPoints"`
	// Enable 是否启用
	Enable bool `yaml:"enable"`
	// Command 启动客户端程序的命令（grpc 类型必需）
	Command string `yaml:"command,omitempty"`
	// Endpoint gRPC 服务地址（grpc 类型必需，客户端程序监听的地址）
	Endpoint string `yaml:"endpoint,omitempty"`
	// Extra 扩展配置（不同 hookType 的特有配置）
	Extra map[string]interface{} `yaml:"extra,omitempty"`
}

// HookRegistration 钩子注册信息
type HookRegistration struct {
	// Id 钩子唯一标识（来自 hook.yaml 的 id 字段）
	Id string `json:"id"`
	// Name 钩子名称
	Name string `json:"name"`
	// Describe 钩子描述
	Describe string `json:"describe,omitempty"`
	// HookCategory 钩子分类（message 或 tenant）
	HookCategory HookCategory `json:"hookCategory"`
	// HookType 钩子类型
	HookType HookType `json:"hookType"`
	// HookPoints 触发点列表
	HookPoints []HookTriggerType `json:"hookPoints"`
	// Enable 是否启用，默认 true
	Enable bool `json:"enable"`
	// Command 启动客户端程序的命令
	Command string `json:"command,omitempty"`
	// Endpoint gRPC 服务地址（grpc 类型必需）
	Endpoint string `json:"endpoint,omitempty"`
	// ConfigPath 配置文件路径
	ConfigPath string `json:"configPath,omitempty"`
	// PluginPath 插件文件路径（goPlugin 类型）
	PluginPath string `json:"pluginPath,omitempty"`
	// Extra 扩展配置
	Extra map[string]interface{} `json:"extra,omitempty"`
	// CreateTime 创建时间
	CreateTime int64 `json:"createTime"`
	// UpdateTime 更新时间
	UpdateTime int64 `json:"updateTime"`
}

// PreRegisteredHook 预注册钩子信息（从 hook.yaml 读取，用于匹配客户端连接）
type PreRegisteredHook struct {
	// Id 钩子唯一标识
	Id string `json:"id"`
	// HookCategory 钩子分类（message 或 tenant）
	HookCategory HookCategory `json:"hookCategory"`
	// Name 钩子名称
	Name string `json:"name"`
	// Command 启动命令
	Command string `json:"command"`
	// Endpoint 客户端地址
	Endpoint string `json:"endpoint"`
	// ConfigPath 配置文件路径
	ConfigPath string `json:"configPath"`
}

// ClientInfo 客户端信息（通过 getInfo 获取）
type ClientInfo struct {
	// Id 钩子唯一标识
	Id string `json:"id"`
	// HookCategory 钩子分类（message 或 tenant）
	HookCategory HookCategory `json:"hookCategory"`
	// Name 钩子名称
	Name string `json:"name"`
}

// ConnectedClientInfo 已连接客户端信息
type ConnectedClientInfo struct {
	// Id 客户端标识
	Id string `json:"id"`
	// HookCategory 钩子分类
	HookCategory HookCategory `json:"hookCategory"`
	// Name 钩子名称
	Name string `json:"name"`
	// ConnectedAt 连接时间
	ConnectedAt int64 `json:"connectedAt"`
	// RemoteAddr 客户端地址
	RemoteAddr string `json:"remoteAddr"`
}

// IGrpcHook 可绑定连接的钩子接口
type IGrpcHook interface {
	// SetConnection 设置客户端连接
	SetConnection(conn *grpc.ClientConn)

	// IsReady 是否已就绪（已绑定连接）
	IsReady() bool

	// GetId 获取钩子标识
	GetId() string

	// GetHookCategory 获取钩子分类
	GetHookCategory() HookCategory

	// GetName 获取钩子名称
	GetName() string

	// GetErrorMessage 获取错误信息
	// 格式: <id>_<hookcategory>_<name> 未连接
	GetErrorMessage() string
}

// HookResponse 钩子响应（插件/Webhook 返回）
// 类型别名，统一使用 proto 包中的定义
type HookResponse = hookproto.HookResponse

// UserSessionContext 用户会话上下文（传递给钩子的精简数据）
type UserSessionContext struct {
	// User 用户名
	User messages.User `json:"user"`
	// Message 当前会话消息
	Message string `json:"message"`
	// SessionId 会话 ID
	SessionId string `json:"sessionId"`
	// Title 会话标题
	Title string `json:"title"`
	// TokensUsage token 使用统计
	TokensUsage int `json:"tokensUsage"`
}

// HookToolCallContext 钩子工具调用上下文
// 类型别名，统一使用 proto 包中的定义
type HookToolCallContext = hookproto.HookToolCallContext
