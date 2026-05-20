package interfaces

// TaskType 任务类型
type TaskType string

const (
	// TaskTypeNormal 普通任务
	TaskTypeNormal TaskType = "normal"
	// TaskTypeCron 定时任务
	TaskTypeCron TaskType = "cron"
)

// ITask 任务
type ITask struct {
	// 任务ID
	Id string `json:"id"`
	// 任务名称
	Name string `json:"name"`
	// 任务描述
	Describe string `json:"describe"`
	// 任务类型
	Type TaskType `json:"type"`
	// 任务正文描述
	Content string `json:"content"`
	// 是否启用
	IsEnabled bool `json:"isEnabled"`
	// 用户名称
	Username string `json:"username"`
	// 运行智能体信息
	RunAgentInfo RunAgentInfo `json:"runAgentInfo"`
	// 定时任务表达式
	Cron string `json:"cron"`
	// 是否仅执行一次
	Once bool `json:"once"`
}

// ITaskResult 任务执行结果
type ITaskResult struct {
	// 任务ID
	Id string `json:"id"`
	// 任务名称
	Name string `json:"name"`
	// 任务类型
	Type TaskType `json:"type"`
	// 任务参数
	Params map[string]interface{} `json:"params"`
	// 任务是否成功
	Success bool `json:"success"`
}



// ITaskManager 任务管理器接口
type ITaskManager interface {
	// GetTasks 获取任务列表
	GetTasks(username string) []ITask

	// GetTask 获取单个任务详情
	GetTask(username string, taskId string) *ITask

	// CreateTask 创建新任务
	CreateTask(task ITask) (*ITask, error)

	// UpdateTask 更新任务
	UpdateTask(username string, task ITask) (*ITask, error)

	// DeleteTask 删除任务（根据任务ID）
	DeleteTask(username string, taskId string) error

	// DeleteTaskByName 删除任务（根据任务名称）
	DeleteTaskByName(username string, taskName string, exact bool) (int, error)

	// FindTasksByName 根据任务名称查找任务
	FindTasksByName(username string, taskName string, exact bool) []ITask
}
