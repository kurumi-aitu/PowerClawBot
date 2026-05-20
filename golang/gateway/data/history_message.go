package data

import "power-claw-bot/common/enums"

// ToolCall 工具调用信息
type ToolCall struct {
	// 工具名称
	ToolName string `json:"toolName"`
	// 工具参数
	Args string `json:"args"`
	// 执行状态
	Status string `json:"status"` // 'pending' | 'success' | 'failed'
	// 执行结果
	Result *string `json:"result,omitempty"`
	// 错误信息
	Error *string `json:"error,omitempty"`
	// 时间戳
	Timestamp *int64 `json:"timestamp,omitempty"`
}

// DocumentInfo 文件附件信息
type DocumentInfo struct {
	// 文件名称
	FileName string `json:"fileName"`
	// 本地路径
	LocalPath string `json:"localPath,omitempty"`
	// 网络请求地址
	Url string `json:"url,omitempty"`
}

// HistoryMessage 历史消息/通用消息结构
type HistoryMessage struct {
	// 消息角色
	Role enums.MessageRole `json:"role"`
	// 消息内容
	Content string `json:"content"`
	// 推理的消息内容
	ReasonContent string `json:"reasonContent,omitempty"`
	// 消息时间戳
	Timestamp int64 `json:"timestamp"`
	// 消息ID
	Id string `json:"id"`
	// 当 role = MessageRole.AskAgent 时，该字段是`询问智能体`
	FromAgent string `json:"fromAgent,omitempty"`
	// 当 role = MessageRole.AskAgent 时，该字段是`被询问智能体`
	ToAgent string `json:"toAgent,omitempty"`
	// 工具调用列表, 当 role = MessageRole.Assistant 时，该字段是工具调用列表
	ToolCalls []ToolCall `json:"toolCalls,omitempty"`
	// 当 role = MessageRole.Assistant 时，该字段是`智能体的名称`, 如果是 AskUser 则是表示哪个`智能体` 来询问用户的
	Agent string `json:"agent,omitempty"`
	// 文件附件列表
	Documents []DocumentInfo `json:"documents,omitempty"`
	// 仅用作前端判断使用
	IsStreaming bool `json:"isStreaming,omitempty"`
}

// Agent 智能体信息
type Agent struct {
	// 智能体名称
	Name string `json:"name"`
	// 智能体描述
	Description string `json:"description"`
	// 头像
	Avatar string `json:"avatar,omitempty"`
}

// Pagination 分页信息
type Pagination struct {
	// 总数
	Total int `json:"total"`
	// 每页数量
	Limit int `json:"limit"`
	// 偏移量
	Offset int `json:"offset"`
	// 是否有更多数据
	HasMore bool `json:"hasMore"`
}

// MessagesResponse 消息列表响应
type MessagesResponse struct {
	// 会话标题
	Title string `json:"title"`
	// 智能体组列表
	AgentGroups []string `json:"agentGroups"`
	// 消息列表
	Messages []HistoryMessage `json:"messages"`
	// 智能体列表
	Agents []Agent `json:"agents"`
	// 分页信息
	Pagination Pagination `json:"pagination"`
}
