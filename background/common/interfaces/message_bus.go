package interfaces

// IIssueBoard 问题看板（类型别名，实际定义在 messages 包）
// IIssueBoard 问题看板
type IIssueBoard struct {
	// 任务看板id
	IssueBoardId string `json:"issueBoardId"`
	// 标题
	Title string `json:"title"`
	// 创建时间
	CreateTime int64 `json:"createTime"`
	// 描述
	Describe string `json:"describe"`
	// 消息列表
	Messages []IIssueBoardSessionMessage `json:"messages"`
	// 订阅者列表
	Subscribes []RunAgentInfo `json:"subscribes"`
}

// IMessageBusManager 消息总线管理器接口
type IMessageBusManager interface {
	// Publish 发布消息
	Publish(message IIssueBoardSessionMessage) error

	// CreateIssueBoard 创建问题看板
	CreateIssueBoard(title string, describe string) (*IIssueBoard, error)

	// RemoveIssueBoard 删除问题看板
	RemoveIssueBoard(issueBoardId string) error

	// GetIssueBoards 获取问题看板列表
	GetIssueBoards() ([]IIssueBoard, error)

	// SubscribeToIssueBoard 订阅问题看板
	SubscribeToIssueBoard(issueBoardId string, agentInfo RunAgentInfo) error

	// StartMessageBus 启动消息管线
	StartMessageBus() error

	// StopMessageBus 停止消息管线
	StopMessageBus() error

	// SetOnRunnerCreated 设置 Runner 创建回调
	// 当问题看板的 Runner 被创建时，会调用此回调
	SetOnRunnerCreated(callback func(issueBoardId string, runner interface{}))
}
