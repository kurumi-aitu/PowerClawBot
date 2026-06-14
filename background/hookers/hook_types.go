package hookers

import (
	"power-claw-bot/common/messages"
	hookproto "power-claw-bot/hookers/proto"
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
	// HookTriggerAuthenticate 租户认证触发点
	HookTriggerAuthenticate HookTriggerType = "authenticate"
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
	// HookTypeGrpc gRPC 服务类型
	HookTypeGrpc HookType = "grpc"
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
	// ListenPort 子模块 gRPC 服务器监听端口（grpc 类型必需）
	ListenPort int `yaml:"listenPort,omitempty"`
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
	// ListenPort 子模块 gRPC 服务器监听端口
	ListenPort int `json:"listenPort,omitempty"`
	// ConfigPath 配置文件路径
	ConfigPath string `json:"configPath,omitempty"`
	// Extra 扩展配置
	Extra map[string]interface{} `json:"extra,omitempty"`
	// CreateTime 创建时间
	CreateTime int64 `json:"createTime"`
	// UpdateTime 更新时间
	UpdateTime int64 `json:"updateTime"`
}

// HookResponse 钩子响应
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
