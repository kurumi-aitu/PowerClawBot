package hookers

import (
	"power-claw-bot/common/config"
	"power-claw-bot/common/messages"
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
	// Name 钩子名称（目录名）
	Name string `yaml:"name"`
	// Desc 钩子描述
	Desc string `yaml:"desc"`
	// HookType 钩子类型
	HookType HookType `yaml:"hookType"`
	// HookPoints 触发点列表
	HookPoints []HookTriggerType `yaml:"hookPoints"`
	// Enable 是否启用
	Enable bool `yaml:"enable"`
	// Extra 扩展配置（不同 hookType 的特有配置）
	Extra map[string]interface{} `yaml:"extra,omitempty"`
}

// HookRegistration 钩子注册信息
type HookRegistration struct {
	// Id 钩子唯一标识（使用目录名）
	Id string `json:"id"`
	// Name 钩子名称
	Name string `json:"name"`
	// Describe 钩子描述
	Describe string `json:"describe,omitempty"`
	// HookType 钩子类型
	HookType HookType `json:"hookType"`
	// HookPoints 触发点列表
	HookPoints []HookTriggerType `json:"hookPoints"`
	// Enable 是否启用，默认 true
	Enable bool `json:"enable"`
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

// HookEvent 钩子事件数据（传递给插件/Webhook 的通用结构）
type HookEvent struct {
	// Event 触发点名称
	Event HookTriggerType `json:"event"`
	// SessionId 会话 ID
	SessionId string `json:"sessionId"`
	// Username 用户名称
	Username string `json:"username"`
	// Data 事件数据（具体类型取决于触发点）
	Data interface{} `json:"data"`
}

// HookResponse 钩子响应（插件/Webhook 返回）
type HookResponse struct {
	// Error 错误信息，非空表示拦截/失败（before_session_message / before_tool 使用）
	Error string `json:"error,omitempty"`
	// Reason 操作原因（可选，用于日志记录）
	Reason string `json:"reason,omitempty"`
}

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
	TokensUsage config.TokensUsage `json:"tokensUsage"`
}

// HookToolCallContext 钩子工具调用上下文
type HookToolCallContext struct {
	// ToolName 工具名称
	ToolName string `json:"toolName"`
	// Args 工具参数（JSON 字符串）
	Args string `json:"args"`
	// Result 工具结果（仅 after_tool）
	Result string `json:"result,omitempty"`
	// SessionId 会话 ID
	SessionId string `json:"sessionId"`
	// Title 会话标题
	Title string `json:"title"`
}
