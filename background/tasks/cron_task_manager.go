package tasks

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"strings"
	"sync"
	"time"

	"github.com/firasdarwish/ore"
	"github.com/google/uuid"
	"github.com/robfig/cron/v3"
)

// CronTaskManager 定时任务管理器
// 使用 robfig/cron 实现定时任务调度
type CronTaskManager struct {
	config             interfaces.IPowerClawConfig
	logger             interfaces.ILogger
	messageRunner      interfaces.IMessageRunner
	workContextManager interfaces.IWorkflowPromptContextManager
	agentManager       interfaces.IAgentManager

	// 任务存储 (taskId -> ITask)
	tasks map[string]interfaces.ITask
	// Cron 调度器 (taskId -> cron.EntryID)
	scheduledTasks map[string]cron.EntryID
	// 任务执行锁 (taskId -> bool)
	taskLocks map[string]bool
	// 用户文件锁 (username -> bool)
	fileLocks map[string]bool

	cronScheduler *cron.Cron
	initialized   bool
	mu            sync.Mutex
	taskMu        sync.Mutex
	fileMu        sync.Mutex
}

// NewCronTaskManager 创建定时任务管理器
func NewCronTaskManager() *CronTaskManager {
	ctx := context.Background()
	config, _ := ore.Get[interfaces.IPowerClawConfig](ctx)
	logger := serverids.GetLogger()
	messageRunner, _ := ore.Get[interfaces.IMessageRunner](ctx)
	workContextManager, _ := ore.Get[interfaces.IWorkflowPromptContextManager](ctx)

	return &CronTaskManager{
		config:             config,
		logger:             logger,
		messageRunner:      messageRunner,
		workContextManager: workContextManager,
		agentManager:       serverids.GetAgentManager(),
		tasks:              make(map[string]interfaces.ITask),
		scheduledTasks:     make(map[string]cron.EntryID),
		taskLocks:          make(map[string]bool),
		fileLocks:          make(map[string]bool),
		cronScheduler:      cron.New(),
	}
}

// Initialize 初始化任务管理器，从磁盘加载所有用户的任务并启动调度
func (m *CronTaskManager) Initialize() error {
	if m.initialized {
		return nil
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	if m.logger != nil {
		m.logger.Info("[CronTaskManager] Initializing task manager...")
	}

	m.ensureTasksDirectory()

	taskFiles := m.getAllUserTaskFiles()
	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] Found %d user task files", len(taskFiles)))
	}

	var overdueTasks []interfaces.ITask

	for _, filePath := range taskFiles {
		username := strings.TrimSuffix(filepath.Base(filePath), ".json")
		userTasks, err := m.loadUserTasks(username)
		if err != nil {
			if m.logger != nil {
				m.logger.Error(fmt.Sprintf("[CronTaskManager] Error loading tasks for user %s", username), err)
			}
			continue
		}

		for _, task := range userTasks {
			m.tasks[task.Id] = task
			m.taskLocks[task.Id] = false

			if task.Once && m.isTaskOverdue(task) {
				if m.logger != nil {
					m.logger.Info(fmt.Sprintf("[CronTaskManager] Found overdue one-time task: %s (%s)", task.Name, task.Id))
				}
				overdueTasks = append(overdueTasks, task)
			} else if task.Type == interfaces.TaskTypeCron && task.Cron != "" {
				m.scheduleTask(task)
			}
		}
	}

	m.cronScheduler.Start()
	m.initialized = true

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] Initialization complete. Loaded %d tasks from %d users", len(m.tasks), len(taskFiles)))
	}

	// 后台执行逾期的单次任务
	for _, task := range overdueTasks {
		go func(t interfaces.ITask) {
			if err := m.executeTask(t); err != nil {
				if m.logger != nil {
					m.logger.Error(fmt.Sprintf("[CronTaskManager] Error executing overdue task %s", t.Id), err)
				}
			}
		}(task)
	}

	return nil
}

// GetTasks 获取任务列表
func (m *CronTaskManager) GetTasks(username string) []interfaces.ITask {
	m.mu.Lock()
	defer m.mu.Unlock()

	var result []interfaces.ITask
	for _, task := range m.tasks {
		if task.Username == username {
			result = append(result, task)
		}
	}
	return result
}

// GetTask 获取单个任务详情
func (m *CronTaskManager) GetTask(username string, taskId string) *interfaces.ITask {
	m.mu.Lock()
	defer m.mu.Unlock()

	task, ok := m.tasks[taskId]
	if !ok || task.Username != username {
		return nil
	}
	return &task
}

// FindTasksByName 根据任务名称查找任务
func (m *CronTaskManager) FindTasksByName(username string, taskName string, exact bool) []interfaces.ITask {
	m.mu.Lock()
	defer m.mu.Unlock()

	var result []interfaces.ITask
	searchKeyword := strings.ToLower(taskName)

	for _, task := range m.tasks {
		if task.Username != username {
			continue
		}
		if exact {
			if strings.EqualFold(task.Name, taskName) {
				result = append(result, task)
			}
		} else {
			if strings.Contains(strings.ToLower(task.Name), searchKeyword) ||
				strings.Contains(strings.ToLower(task.Describe), searchKeyword) {
				result = append(result, task)
			}
		}
	}
	return result
}

// CreateTask 创建新任务
func (m *CronTaskManager) CreateTask(task interfaces.ITask) (*interfaces.ITask, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	if _, exists := m.tasks[task.Id]; exists {
		return nil, fmt.Errorf("任务 %s 已存在", task.Id)
	}

	// 验证 cron 表达式
	if task.Type == interfaces.TaskTypeCron && task.Cron != "" {
		if _, err := parseCronExpression(task.Cron); err != nil {
			return nil, fmt.Errorf("无效的 cron 表达式: %s， 错误信息 : %w", task.Cron, err)
		}
	}

	m.tasks[task.Id] = task
	m.taskLocks[task.Id] = false

	// 检查单次任务是否逾期
	if task.Once && m.isTaskOverdue(task) {
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("[CronTaskManager] Task created: %s (%s) - Overdue, executing immediately", task.Name, task.Id))
		}
		if err := m.saveUserTasks(task.Username); err != nil {
			return nil, err
		}
		go func() {
			if err := m.executeTask(task); err != nil {
				m.logger.Error("[CronTaskManager] Error executing overdue task %s: %w", task.Id, err)
			}
		}()
	} else {
		m.scheduleTask(task)
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("[CronTaskManager] Task created: %s (%s)", task.Name, task.Id))
		}
		if err := m.saveUserTasks(task.Username); err != nil {
			return nil, err
		}
	}

	return &task, nil
}

// UpdateTask 更新任务
func (m *CronTaskManager) UpdateTask(username string, task interfaces.ITask) (*interfaces.ITask, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	oldTask, exists := m.tasks[task.Id]
	if !exists {
		return nil, fmt.Errorf("任务 %s 不存在", task.Id)
	}
	if oldTask.Username != username {
		return nil, fmt.Errorf("用户 %s 无权更新任务 %s", username, task.Id)
	}

	// 验证 cron 表达式
	if task.Type == interfaces.TaskTypeCron && task.Cron != "" {
		if _, err := parseCronExpression(task.Cron); err != nil {
			return nil, fmt.Errorf("无效的 cron 表达式: %s", task.Cron)
		}
	}

	m.tasks[task.Id] = task
	m.scheduleTask(task)

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] Task updated: %s (%s)", task.Name, task.Id))
	}

	// 如果用户名改变，更新两个用户的文件
	if oldTask.Username != task.Username {
		m.saveUserTasks(oldTask.Username)
		m.saveUserTasks(task.Username)
	} else {
		m.saveUserTasks(task.Username)
	}

	return &task, nil
}

// DeleteTask 删除任务（根据任务ID）
func (m *CronTaskManager) DeleteTask(username string, taskId string) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	task, exists := m.tasks[taskId]
	if !exists {
		return fmt.Errorf("任务 %s 不存在", taskId)
	}
	if task.Username != username {
		return fmt.Errorf("用户 %s 无权删除任务 %s", username, taskId)
	}

	m.unscheduleTask(taskId)
	delete(m.tasks, taskId)
	delete(m.taskLocks, taskId)

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] Task deleted: %s by user %s", taskId, username))
	}

	return m.saveUserTasks(username)
}

// DeleteTaskByName 删除任务（根据任务名称）
func (m *CronTaskManager) DeleteTaskByName(username string, taskName string, exact bool) (int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	matchedTasks := m.findTasksByNameInternal(username, taskName, exact)
	if len(matchedTasks) == 0 {
		return 0, nil
	}

	for _, task := range matchedTasks {
		m.unscheduleTask(task.Id)
		delete(m.tasks, task.Id)
		delete(m.taskLocks, task.Id)
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("[CronTaskManager] Task deleted by name: %s (%s) by user %s", task.Name, task.Id, username))
		}
	}

	if err := m.saveUserTasks(username); err != nil {
		return 0, err
	}

	return len(matchedTasks), nil
}

// Destroy 销毁任务管理器，停止所有调度任务
func (m *CronTaskManager) Destroy() {
	m.mu.Lock()
	defer m.mu.Unlock()

	if m.logger != nil {
		m.logger.Info("[CronTaskManager] Destroying task manager...")
	}

	m.cronScheduler.Stop()
	m.tasks = make(map[string]interfaces.ITask)
	m.scheduledTasks = make(map[string]cron.EntryID)
	m.taskLocks = make(map[string]bool)
	m.fileLocks = make(map[string]bool)
	m.initialized = false

	if m.logger != nil {
		m.logger.Info("[CronTaskManager] Task manager destroyed")
	}
}

// --- 私有方法 ---

// findTasksByNameInternal 内部查找方法（调用者需持有锁）
func (m *CronTaskManager) findTasksByNameInternal(username string, taskName string, exact bool) []interfaces.ITask {
	var result []interfaces.ITask
	searchKeyword := strings.ToLower(taskName)

	for _, task := range m.tasks {
		if task.Username != username {
			continue
		}
		if exact {
			if strings.EqualFold(task.Name, taskName) {
				result = append(result, task)
			}
		} else {
			if strings.Contains(strings.ToLower(task.Name), searchKeyword) ||
				strings.Contains(strings.ToLower(task.Describe), searchKeyword) {
				result = append(result, task)
			}
		}
	}
	return result
}

// getTaskFilePath 获取任务文件路径
func (m *CronTaskManager) getTaskFilePath(username string) string {
	tasksDir := filepath.Join(m.config.GetRootDir(), "tasks")
	return filepath.Join(tasksDir, fmt.Sprintf("%s.json", username))
}

// ensureTasksDirectory 确保任务目录存在
func (m *CronTaskManager) ensureTasksDirectory() {
	tasksDir := filepath.Join(m.config.GetRootDir(), "tasks")
	os.MkdirAll(tasksDir, 0755)
}

// getAllUserTaskFiles 获取所有用户的任务文件
func (m *CronTaskManager) getAllUserTaskFiles() []string {
	tasksDir := filepath.Join(m.config.GetRootDir(), "tasks")
	entries, err := os.ReadDir(tasksDir)
	if err != nil {
		return nil
	}

	var files []string
	for _, entry := range entries {
		if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".json") {
			files = append(files, filepath.Join(tasksDir, entry.Name()))
		}
	}
	return files
}

// loadUserTasks 从文件加载用户任务
func (m *CronTaskManager) loadUserTasks(username string) ([]interfaces.ITask, error) {
	filePath := m.getTaskFilePath(username)
	data, err := os.ReadFile(filePath)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}

	if len(data) == 0 {
		return nil, nil
	}

	var tasks []interfaces.ITask
	if err := json.Unmarshal(data, &tasks); err != nil {
		return nil, err
	}
	return tasks, nil
}

// saveUserTasks 保存用户任务到文件
func (m *CronTaskManager) saveUserTasks(username string) error {
	m.ensureTasksDirectory()

	var userTasks []interfaces.ITask
	for _, task := range m.tasks {
		if task.Username == username {
			userTasks = append(userTasks, task)
		}
	}

	filePath := m.getTaskFilePath(username)
	data, err := json.MarshalIndent(userTasks, "", "  ")
	if err != nil {
		return err
	}

	return os.WriteFile(filePath, data, 0644)
}

// isTaskOverdue 检查任务是否已经逾期
func (m *CronTaskManager) isTaskOverdue(task interfaces.ITask) bool {
	if task.Cron == "" || !task.Once {
		return false
	}

	schedule, err := parseCronExpression(task.Cron)
	if err != nil {
		return false
	}

	nextExecution := schedule.Next(time.Now())
	return nextExecution.Before(time.Now())
}

// scheduleTask 调度任务
func (m *CronTaskManager) scheduleTask(task interfaces.ITask) {
	if task.Cron == "" || task.Type != interfaces.TaskTypeCron {
		return
	}

	// 停止已有的调度
	m.unscheduleTask(task.Id)

	entryID, err := m.cronScheduler.AddFunc(task.Cron, func() {
		if err := m.executeTask(task); err != nil {
			if m.logger != nil {
				m.logger.Error(fmt.Sprintf("[CronTaskManager] Error executing task %s", task.Id), err)
			}
		}
		if task.Once {
			m.unscheduleTask(task.Id)
		}
	})
	if err != nil {
		if m.logger != nil {
			m.logger.Error(fmt.Sprintf("[CronTaskManager] Error scheduling task %s", task.Id), err)
		}
		return
	}

	m.scheduledTasks[task.Id] = entryID

	// 根据启用状态暂停或恢复
	if !task.IsEnabled {
		m.cronScheduler.Remove(entryID)
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] Task %s scheduled with cron: %s, enabled: %t", task.Id, task.Cron, task.IsEnabled))
	}
}

// unscheduleTask 取消任务调度
func (m *CronTaskManager) unscheduleTask(taskId string) {
	if entryID, ok := m.scheduledTasks[taskId]; ok {
		m.cronScheduler.Remove(entryID)
		delete(m.scheduledTasks, taskId)
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("[CronTaskManager] Task %s unscheduled", taskId))
		}
	}
}

// executeTask 执行任务
func (m *CronTaskManager) executeTask(task interfaces.ITask) error {
	if !task.IsEnabled {
		return nil
	}

	// 尝试获取任务执行锁
	m.taskMu.Lock()
	if m.taskLocks[task.Id] {
		m.taskMu.Unlock()
		return nil
	}
	m.taskLocks[task.Id] = true
	m.taskMu.Unlock()

	defer func() {
		m.taskMu.Lock()
		m.taskLocks[task.Id] = false
		m.taskMu.Unlock()
	}()

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] Executing task: %s (%s)", task.Name, task.Id))
	}

	if m.messageRunner == nil {
		return fmt.Errorf("消息运行器未初始化")
	}

	// 获取用户的最新 sessionId
	var sessionId string
	if m.workContextManager != nil {
		sid, err := m.workContextManager.GetUserLatestSession(task.Username)
		if err == nil && sid != nil {
			sessionId = *sid
		}
	}
	if sessionId == "" {
		sessionId = uuid.New().String()
	}

	// 构造消息会话
	runType := interfaces.MessageRunChannelTypeRunAgentOrGroup
	messageSession := interfaces.AgentOrGroupSessionMessage{
		MessageSession: interfaces.MessageSession{
			SessionId:        sessionId,
			NewMessage:       fmt.Sprintf("[系统任务消息, 创建于智能体 : %s] : %s", m.agentManager.GetRunAgentName(task.RunAgentInfo), task.Content),
			Documents:        nil,
			From:             interfaces.MessageFromChannelTypeTasks,
			RunMessageAsType: runType,
			MessageId:        uuid.New().String(),
			User: interfaces.MessageSessionUser{
				Id:       uuid.New().String(),
				Username: task.Username,
				Role:     "user",
			},
			CreateTime: time.Now().UnixMilli(),
		},
		RunAgentInfo: task.RunAgentInfo,
	}

	// 执行任务
	if err := m.messageRunner.RunSessionMessage(messageSession); err != nil {
		// 即使失败，单次任务也应删除
		if task.Once {
			m.mu.Lock()
			m.unscheduleTask(task.Id)
			delete(m.tasks, task.Id)
			delete(m.taskLocks, task.Id)
			m.saveUserTasks(task.Username)
			m.mu.Unlock()
		}
		return err
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] Task %s executed successfully", task.Id))
	}

	// 单次任务执行后删除
	if task.Once {
		m.mu.Lock()
		m.unscheduleTask(task.Id)
		delete(m.tasks, task.Id)
		delete(m.taskLocks, task.Id)
		m.saveUserTasks(task.Username)
		m.mu.Unlock()

		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("[CronTaskManager] One-time task %s has been deleted", task.Id))
		}
	}

	return nil
}

// parseCronExpression 解析 cron 表达式，自动兼容 5/6 字段格式和描述符
func parseCronExpression(expr string) (cron.Schedule, error) {
	// 按字段数量从少到多依次尝试
	parserOptions := []cron.ParseOption{
		cron.Minute | cron.Hour | cron.Dom | cron.Month | cron.Dow | cron.Descriptor,               // 5 字段 + 描述符
		cron.Second | cron.Minute | cron.Hour | cron.Dom | cron.Month | cron.Dow | cron.Descriptor, // 6 字段 + 描述符
	}

	var lastErr error
	for _, opt := range parserOptions {
		schedule, err := cron.NewParser(opt).Parse(expr)
		if err == nil {
			return schedule, nil
		}
		lastErr = err
	}

	return nil, lastErr
}
