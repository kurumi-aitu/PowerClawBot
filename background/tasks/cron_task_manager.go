package tasks

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	sq "github.com/Masterminds/squirrel"
	"github.com/google/uuid"
	"github.com/robfig/cron/v3"

	"power-claw-bot/common/database"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
)

// taskRow 任务数据库行（对应 user_tasks 表）
type taskRow struct {
	ID             string  `db:"id"`
	UserID         string  `db:"user_id"`
	Name           string  `db:"name"`
	Description    *string `db:"description"`
	Type           string  `db:"type"`
	Content        *string `db:"content"`
	IsEnabled      bool    `db:"is_enabled"`
	RunAgentName   *string `db:"run_agent_name"`
	RunAgentType   *string `db:"run_agent_type"`
	CronExpression *string `db:"cron_expression"`
	IsOnce         bool    `db:"is_once"`
	LastRunAt      *int64  `db:"last_run_at"`
	CreatedAt      int64   `db:"created_at"`
	UpdatedAt      int64   `db:"updated_at"`
}

// CronTaskManager 定时任务管理器（数据库版本）
type CronTaskManager struct {
	db                 database.IDatabase
	logger             interfaces.ILogger
	messageRunner      interfaces.IMessageRunner
	workContextManager interfaces.IWorkflowPromptContextManager
	agentManager       interfaces.IAgentManager

	// 内存缓存 (taskId -> ITask)
	tasks map[string]interfaces.ITask
	// Cron 调度器 (taskId -> cron.EntryID)
	scheduledTasks map[string]cron.EntryID
	// 任务执行锁 (taskId -> bool)
	taskLocks map[string]bool

	cronScheduler *cron.Cron
	initialized   bool
	mu            sync.Mutex
	taskMu        sync.Mutex
}

// NewCronTaskManager 创建定时任务管理器
func NewCronTaskManager() *CronTaskManager {
	ctx := context.Background()

	logger := serverids.GetLogger()
	db := serverids.GetDataBase()
	messageRunner := serverids.GetMessageRunner()
	workContextManager := serverids.GetWorkflowPromptContextManager()

	_ = ctx
	return &CronTaskManager{
		db:                 db,
		logger:             logger,
		messageRunner:      messageRunner,
		workContextManager: workContextManager,
		agentManager:       serverids.GetAgentManager(),
		tasks:              make(map[string]interfaces.ITask),
		scheduledTasks:     make(map[string]cron.EntryID),
		taskLocks:          make(map[string]bool),
		cronScheduler:      cron.New(),
	}
}

// Initialize 初始化任务管理器，从数据库加载所有任务并启动调度
func (m *CronTaskManager) Initialize() error {
	if m.initialized {
		return nil
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	if m.logger != nil {
		m.logger.Info("[CronTaskManager] 初始化任务管理器...")
	}

	ctx := context.Background()
	rows, err := m.dbListAll(ctx)
	if err != nil {
		return fmt.Errorf("加载任务失败: %w", err)
	}

	var overdueTasks []interfaces.ITask

	for _, row := range rows {
		task := rowToITask(row)
		m.tasks[task.Id] = task
		m.taskLocks[task.Id] = false

		if task.Once && m.isTaskOverdue(task) {
			overdueTasks = append(overdueTasks, task)
		} else if task.Type == interfaces.TaskTypeCron && task.Cron != "" {
			m.scheduleTask(task)
		}
	}

	m.cronScheduler.Start()
	m.initialized = true

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] 初始化完成，加载 %d 个任务", len(m.tasks)))
	}

	for _, task := range overdueTasks {
		go func(t interfaces.ITask) {
			if err := m.executeTask(t); err != nil {
				if m.logger != nil {
					m.logger.Error(fmt.Sprintf("[CronTaskManager] 执行逾期任务失败 %s", t.Id), err)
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
	return m.findTasksByNameInternal(username, taskName, exact)
}

// CreateTask 创建新任务
func (m *CronTaskManager) CreateTask(task interfaces.ITask) (*interfaces.ITask, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	if task.Type == interfaces.TaskTypeCron && task.Cron != "" {
		if _, err := parseCronExpression(task.Cron); err != nil {
			return nil, fmt.Errorf("无效的 cron 表达式: %s，错误: %w", task.Cron, err)
		}
	}

	if task.Id == "" {
		task.Id = uuid.New().String()
	}

	ctx := context.Background()
	if err := m.dbCreate(ctx, task); err != nil {
		return nil, err
	}

	m.tasks[task.Id] = task
	m.taskLocks[task.Id] = false

	if task.Once && m.isTaskOverdue(task) {
		go func() {
			if err := m.executeTask(task); err != nil && m.logger != nil {
				m.logger.Error(fmt.Sprintf("[CronTaskManager] 执行逾期任务失败 %s", task.Id), err)
			}
		}()
	} else {
		m.scheduleTask(task)
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] 任务已创建: %s (%s)", task.Name, task.Id))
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

	if task.Type == interfaces.TaskTypeCron && task.Cron != "" {
		if _, err := parseCronExpression(task.Cron); err != nil {
			return nil, fmt.Errorf("无效的 cron 表达式: %s", task.Cron)
		}
	}

	ctx := context.Background()
	if err := m.dbUpdate(ctx, task); err != nil {
		return nil, err
	}

	m.tasks[task.Id] = task
	m.scheduleTask(task)

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] 任务已更新: %s (%s)", task.Name, task.Id))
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

	ctx := context.Background()
	if err := m.dbDelete(ctx, taskId); err != nil {
		return err
	}

	m.unscheduleTask(taskId)
	delete(m.tasks, taskId)
	delete(m.taskLocks, taskId)

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] 任务已删除: %s", taskId))
	}
	return nil
}

// DeleteTaskByName 删除任务（根据任务名称）
func (m *CronTaskManager) DeleteTaskByName(username string, taskName string, exact bool) (int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	matched := m.findTasksByNameInternal(username, taskName, exact)
	if len(matched) == 0 {
		return 0, nil
	}

	ctx := context.Background()
	for _, task := range matched {
		if err := m.dbDelete(ctx, task.Id); err != nil {
			return 0, err
		}
		m.unscheduleTask(task.Id)
		delete(m.tasks, task.Id)
		delete(m.taskLocks, task.Id)
	}

	return len(matched), nil
}

// Destroy 销毁任务管理器
func (m *CronTaskManager) Destroy() {
	m.mu.Lock()
	defer m.mu.Unlock()

	m.cronScheduler.Stop()
	m.tasks = make(map[string]interfaces.ITask)
	m.scheduledTasks = make(map[string]cron.EntryID)
	m.taskLocks = make(map[string]bool)
	m.initialized = false
}

// ---------------------------------------------------------------------------
// 数据库操作方法
// ---------------------------------------------------------------------------

func (m *CronTaskManager) dbListAll(ctx context.Context) ([]*taskRow, error) {
	b := database.NewBuilder(m.db.GetDialect())
	query, args, err := b.Select("*").From("user_tasks").OrderBy("created_at DESC").ToSql()
	if err != nil {
		return nil, err
	}
	var rows []*taskRow
	if err := m.db.SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, err
	}
	return rows, nil
}

func (m *CronTaskManager) dbCreate(ctx context.Context, task interfaces.ITask) error {
	b := database.NewBuilder(m.db.GetDialect())
	now := time.Now().UnixMilli()

	row := iTaskToRow(task)
	row.CreatedAt = now
	row.UpdatedAt = now

	query, args, err := b.Insert("user_tasks").
		Columns("id", "user_id", "name", "description", "type", "content", "is_enabled",
			"run_agent_name", "run_agent_type", "cron_expression", "is_once", "created_at", "updated_at").
		Values(row.ID, row.UserID, row.Name, row.Description, row.Type, row.Content, row.IsEnabled,
			row.RunAgentName, row.RunAgentType, row.CronExpression, row.IsOnce, row.CreatedAt, row.UpdatedAt).
		ToSql()
	if err != nil {
		return err
	}
	_, err = m.db.ExecContext(ctx, query, args...)
	return err
}

func (m *CronTaskManager) dbUpdate(ctx context.Context, task interfaces.ITask) error {
	b := database.NewBuilder(m.db.GetDialect())
	row := iTaskToRow(task)
	row.UpdatedAt = time.Now().UnixMilli()

	query, args, err := b.Update("user_tasks").
		Set("name", row.Name).
		Set("description", row.Description).
		Set("type", row.Type).
		Set("content", row.Content).
		Set("is_enabled", row.IsEnabled).
		Set("run_agent_name", row.RunAgentName).
		Set("run_agent_type", row.RunAgentType).
		Set("cron_expression", row.CronExpression).
		Set("is_once", row.IsOnce).
		Set("updated_at", row.UpdatedAt).
		Where(sq.Eq{"id": row.ID}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = m.db.ExecContext(ctx, query, args...)
	return err
}

func (m *CronTaskManager) dbDelete(ctx context.Context, id string) error {
	b := database.NewBuilder(m.db.GetDialect())
	query, args, err := b.Delete("user_tasks").Where(sq.Eq{"id": id}).ToSql()
	if err != nil {
		return err
	}
	_, err = m.db.ExecContext(ctx, query, args...)
	return err
}

func (m *CronTaskManager) dbUpdateLastRunAt(ctx context.Context, id string) error {
	b := database.NewBuilder(m.db.GetDialect())
	query, args, err := b.Update("user_tasks").
		Set("last_run_at", time.Now().UnixMilli()).
		Where(sq.Eq{"id": id}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = m.db.ExecContext(ctx, query, args...)
	return err
}

// ---------------------------------------------------------------------------
// 调度和执行方法
// ---------------------------------------------------------------------------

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

func (m *CronTaskManager) scheduleTask(task interfaces.ITask) {
	if task.Cron == "" || task.Type != interfaces.TaskTypeCron {
		return
	}
	m.unscheduleTask(task.Id)

	entryID, err := m.cronScheduler.AddFunc(task.Cron, func() {
		if err := m.executeTask(task); err != nil {
			if m.logger != nil {
				m.logger.Error(fmt.Sprintf("[CronTaskManager] 执行任务失败 %s", task.Id), err)
			}
		}
		if task.Once {
			m.unscheduleTask(task.Id)
		}
	})
	if err != nil {
		if m.logger != nil {
			m.logger.Error(fmt.Sprintf("[CronTaskManager] 调度任务失败 %s", task.Id), err)
		}
		return
	}

	m.scheduledTasks[task.Id] = entryID
	if !task.IsEnabled {
		m.cronScheduler.Remove(entryID)
	}
}

func (m *CronTaskManager) unscheduleTask(taskId string) {
	if entryID, ok := m.scheduledTasks[taskId]; ok {
		m.cronScheduler.Remove(entryID)
		delete(m.scheduledTasks, taskId)
	}
}

func (m *CronTaskManager) executeTask(task interfaces.ITask) error {
	if !task.IsEnabled {
		return nil
	}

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
		m.logger.Info(fmt.Sprintf("[CronTaskManager] 执行任务: %s (%s)", task.Name, task.Id))
	}

	if m.messageRunner == nil {
		return fmt.Errorf("消息运行器未初始化")
	}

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

	ctx := context.Background()
	_ = m.dbUpdateLastRunAt(ctx, task.Id)

	if err := m.messageRunner.RunSessionMessage(messageSession); err != nil {
		if task.Once {
			m.mu.Lock()
			m.unscheduleTask(task.Id)
			delete(m.tasks, task.Id)
			delete(m.taskLocks, task.Id)
			_ = m.dbDelete(ctx, task.Id)
			m.mu.Unlock()
		}
		return err
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[CronTaskManager] 任务执行成功 %s", task.Id))
	}

	if task.Once {
		m.mu.Lock()
		m.unscheduleTask(task.Id)
		delete(m.tasks, task.Id)
		delete(m.taskLocks, task.Id)
		_ = m.dbDelete(ctx, task.Id)
		m.mu.Unlock()
	}

	return nil
}

func parseCronExpression(expr string) (cron.Schedule, error) {
	parserOptions := []cron.ParseOption{
		cron.Minute | cron.Hour | cron.Dom | cron.Month | cron.Dow | cron.Descriptor,
		cron.Second | cron.Minute | cron.Hour | cron.Dom | cron.Month | cron.Dow | cron.Descriptor,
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

// ---------------------------------------------------------------------------
// 数据转换
// ---------------------------------------------------------------------------

func rowToITask(row *taskRow) interfaces.ITask {
	task := interfaces.ITask{
		Id:       row.ID,
		Username: row.UserID,
		Type:     interfaces.TaskType(row.Type),
		IsEnabled: row.IsEnabled,
		Once:     row.IsOnce,
	}
	task.Name = row.Name
	if row.Description != nil {
		task.Describe = *row.Description
	}
	if row.Content != nil {
		task.Content = *row.Content
	}
	if row.CronExpression != nil {
		task.Cron = *row.CronExpression
	}
	// RunAgentInfo
	if row.RunAgentName != nil {
		task.RunAgentInfo.Name = *row.RunAgentName
	}
	if row.RunAgentType != nil {
		task.RunAgentInfo.Type = interfaces.RunAgentType(*row.RunAgentType)
	}
	return task
}

func iTaskToRow(task interfaces.ITask) *taskRow {
	row := &taskRow{
		ID:        task.Id,
		UserID:    task.Username,
		Name:      task.Name,
		Type:      string(task.Type),
		IsEnabled: task.IsEnabled,
		IsOnce:    task.Once,
	}
	if task.Describe != "" {
		row.Description = &task.Describe
	}
	if task.Content != "" {
		row.Content = &task.Content
	}
	if task.Cron != "" {
		row.CronExpression = &task.Cron
	}
	if task.RunAgentInfo.Name != "" {
		row.RunAgentName = &task.RunAgentInfo.Name
		agentType := string(task.RunAgentInfo.Type)
		row.RunAgentType = &agentType
	}
	return row
}

// 确保实现 ITaskManager 接口（用于编译时检查）
var _ interfaces.ITaskManager = (*CronTaskManager)(nil)

