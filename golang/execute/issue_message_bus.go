package execute

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"sync"
	"time"
)

// IssueMessageBus 问题看板消息总线
type IssueMessageBus struct {
	// 用户 session 工作流上下文
	userContext interfaces.IUserWorkflowSessionContext
	// Runner 注册回调
	onRunnerCreated func(issueBoardId string, runner *Runner)
	// 日志
	logger interfaces.ILogger
	// 智能体管理
	agentManager interfaces.IAgentManager
	// 看板操作锁
	boardOperationLocks map[string]chan struct{}
	// 每个看板的消费循环运行标志
	boardRunningMap map[string]bool
	// 消息管线总开关
	running bool
	// 消息消费轮询间隔（毫秒）
	pollInterval int
	mu           sync.Mutex
}

// NewIssueMessageBus 创建问题看板消息总线
func NewIssueMessageBus() *IssueMessageBus {
	logger := serverids.GetLogger()
	agentManager := serverids.GetAgentManager()

	return &IssueMessageBus{
		logger:              logger,
		agentManager:        agentManager,
		boardOperationLocks: make(map[string]chan struct{}),
		boardRunningMap:     make(map[string]bool),
		pollInterval:        100,
	}
}

// acquireLock 获取操作锁
func (bus *IssueMessageBus) acquireLock(issueBoardId string) {
	bus.mu.Lock()
	lock, ok := bus.boardOperationLocks[issueBoardId]
	if !ok {
		lock = make(chan struct{}, 1)
		lock <- struct{}{}
		bus.boardOperationLocks[issueBoardId] = lock
	}
	bus.mu.Unlock()

	<-lock
}

// releaseLock 释放操作锁
func (bus *IssueMessageBus) releaseLock(issueBoardId string) {
	bus.mu.Lock()
	lock, ok := bus.boardOperationLocks[issueBoardId]
	bus.mu.Unlock()

	if ok {
		select {
		case lock <- struct{}{}:
		default:
		}
	}
}

// ensureContext 确保 userContext 已初始化
func (bus *IssueMessageBus) ensureContext() error {
	if bus.userContext == nil {
		return fmt.Errorf("IssueMessageBus: userContext 未初始化")
	}
	return nil
}

// Publish 发布消息到问题看板
func (bus *IssueMessageBus) Publish(message interfaces.IIssueBoardSessionMessage) error {
	if err := bus.ensureContext(); err != nil {
		return err
	}

	issueBoardId := message.IssueBoardId
	if bus.logger != nil {
		bus.logger.Debug(fmt.Sprintf("[IssueMessageBus] 发布消息到看板 %s, messageId: %s", issueBoardId, message.MessageId))
	}

	bus.acquireLock(issueBoardId)
	defer bus.releaseLock(issueBoardId)

	// 将消息加入队列
	if err := bus.userContext.AppendIssureBoardMessageQueue(issueBoardId, message); err != nil {
		return err
	}

	// 查找对应的看板并同步消息列表
	boards := bus.userContext.GetIssureBoards()
	for i := range boards {
		if boards[i].IssueBoardId == issueBoardId {
			boards[i].Messages = append(boards[i].Messages, message)
			break
		}
	}

	return nil
}

// CreateIssueBoard 创建问题看板
func (bus *IssueMessageBus) CreateIssueBoard(title string, describe string) (*interfaces.IIssueBoard, error) {
	if err := bus.ensureContext(); err != nil {
		return nil, err
	}

	issueBoardId := fmt.Sprintf("ib_%d_%d", time.Now().UnixMilli(), time.Now().Nanosecond()%1000000)

	board := interfaces.IIssueBoard{
		IssueBoardId: issueBoardId,
		Title:        title,
		Describe:     describe,
		CreateTime:   time.Now().UnixMilli(),
		Messages:     make([]interfaces.IIssueBoardSessionMessage, 0),
		Subscribes:   make([]interfaces.RunAgentInfo, 0),
	}

	// 初始化该看板的消息队列和执行堆栈
	boards := bus.userContext.GetIssureBoards()
	boards = append(boards, board)

	bus.userContext.GetIssureBoardMessageQueue(issueBoardId)

	stacks := bus.userContext.GetIssureBoardExecuteStack()
	stacks[issueBoardId] = make([]interfaces.IssureBoardStack, 0)

	if bus.logger != nil {
		bus.logger.Info(fmt.Sprintf("[IssueMessageBus] 创建问题看板: %s, id: %s", title, issueBoardId))
	}

	// 如果消息管线已启动，为新看板启动独立的消费循环
	if bus.running {
		bus.startBoardConsumer(issueBoardId)
	}

	return &board, nil
}

// RemoveIssueBoard 删除问题看板
func (bus *IssueMessageBus) RemoveIssueBoard(issueBoardId string) error {
	if err := bus.ensureContext(); err != nil {
		return err
	}

	bus.logger.Info(fmt.Sprintf("[IssueMessageBus] 删除问题看板: %s", issueBoardId))

	// 先停止该看板的消费循环
	bus.stopBoardConsumer(issueBoardId)

	bus.userContext.DeleteIssureBoardMessage(issueBoardId)
	return nil
}

// GetIssueBoards 获取所有问题看板
func (bus *IssueMessageBus) GetIssueBoards() ([]interfaces.IIssueBoard, error) {
	if err := bus.ensureContext(); err != nil {
		return nil, err
	}
	return bus.userContext.GetIssureBoards(), nil
}

// SubscribeToIssueBoard 订阅问题看板
func (bus *IssueMessageBus) SubscribeToIssueBoard(issueBoardId string, agentInfo interfaces.RunAgentInfo) error {
	if err := bus.ensureContext(); err != nil {
		return err
	}

	bus.acquireLock(issueBoardId)
	defer bus.releaseLock(issueBoardId)

	boards := bus.userContext.GetIssureBoards()
	for i := range boards {
		if boards[i].IssueBoardId == issueBoardId {
			// 检查是否已订阅
			for _, s := range boards[i].Subscribes {
				if s.Name == agentInfo.Name && s.Type == agentInfo.Type {
					return nil
				}
			}
			boards[i].Subscribes = append(boards[i].Subscribes, agentInfo)
			if bus.logger != nil {
				bus.logger.Info(fmt.Sprintf("[IssueMessageBus] 智能体 %s(%s) 订阅看板 %s", agentInfo.Name, agentInfo.Type, issueBoardId))
			}
			return nil
		}
	}

	return fmt.Errorf("问题看板 %s 不存在", issueBoardId)
}

// StartMessageBus 启动消息管线
func (bus *IssueMessageBus) StartMessageBus() error {
	if bus.running {
		if bus.logger != nil {
			bus.logger.Warn("[IssueMessageBus] 消息管线已在运行中")
		}
		return nil
	}

	if err := bus.ensureContext(); err != nil {
		return err
	}

	bus.running = true
	if bus.logger != nil {
		bus.logger.Info(fmt.Sprintf("[IssueMessageBus] 启动消息管线，看板数量: %d", len(bus.userContext.GetIssureBoards())))
	}

	// 为每个已有的看板启动独立的消费循环
	for _, board := range bus.userContext.GetIssureBoards() {
		bus.startBoardConsumer(board.IssueBoardId)
	}

	return nil
}

// StopMessageBus 停止消息管线
func (bus *IssueMessageBus) StopMessageBus() error {
	if bus.logger != nil {
		bus.logger.Info("[IssueMessageBus] 停止消息管线")
	}
	bus.running = false

	bus.mu.Lock()
	for issueBoardId := range bus.boardRunningMap {
		bus.boardRunningMap[issueBoardId] = false
	}
	bus.mu.Unlock()

	return nil
}

// SetOnRunnerCreated 设置 Runner 创建回调
func (bus *IssueMessageBus) SetOnRunnerCreated(callback func(issueBoardId string, runner interface{})) {
	bus.onRunnerCreated = func(issueBoardId string, runner *Runner) {
		callback(issueBoardId, runner)
	}
}

// startBoardConsumer 启动单个看板的消费循环
func (bus *IssueMessageBus) startBoardConsumer(issueBoardId string) {
	bus.mu.Lock()
	if bus.boardRunningMap[issueBoardId] {
		bus.mu.Unlock()
		return
	}
	bus.boardRunningMap[issueBoardId] = true
	bus.mu.Unlock()

	if bus.logger != nil {
		bus.logger.Debug(fmt.Sprintf("[IssueMessageBus] 启动看板消费循环: %s", issueBoardId))
	}

	go bus.boardConsumeLoop(issueBoardId)
}

// stopBoardConsumer 停止单个看板的消费循环
func (bus *IssueMessageBus) stopBoardConsumer(issueBoardId string) {
	bus.mu.Lock()
	bus.boardRunningMap[issueBoardId] = false
	bus.mu.Unlock()

	if bus.logger != nil {
		bus.logger.Debug(fmt.Sprintf("[IssueMessageBus] 停止看板消费循环: %s", issueBoardId))
	}
}

// boardConsumeLoop 单个看板的独立消费循环
func (bus *IssueMessageBus) boardConsumeLoop(issueBoardId string) {
	if bus.logger != nil {
		bus.logger.Debug(fmt.Sprintf("[IssueMessageBus] 看板 %s 消费循环已启动", issueBoardId))
	}

	for bus.running && bus.boardRunningMap[issueBoardId] {
		time.Sleep(time.Duration(bus.pollInterval) * time.Millisecond)

		boardQueue := bus.userContext.GetIssureBoardMessageQueue(issueBoardId)
		if len(*boardQueue) == 0 {
			continue
		}

		bus.acquireLock(issueBoardId)

		// 取出队首消息
		if len(*boardQueue) == 0 {
			bus.releaseLock(issueBoardId)
			continue
		}
		message := (*boardQueue)[0]
		*boardQueue = (*boardQueue)[1:]

		boards := bus.userContext.GetIssureBoards()
		var board *interfaces.IIssueBoard
		for i := range boards {
			if boards[i].IssueBoardId == issueBoardId {
				board = &boards[i]
				break
			}
		}

		if board == nil {
			bus.releaseLock(issueBoardId)
			continue
		}

		// 处理消息
		bus.handleBoardMessage(*board, message)
		message.IsHandled = boolPtr(true)

		bus.releaseLock(issueBoardId)
	}

	bus.mu.Lock()
	delete(bus.boardRunningMap, issueBoardId)
	bus.mu.Unlock()

	if bus.logger != nil {
		bus.logger.Debug(fmt.Sprintf("[IssueMessageBus] 看板 %s 消费循环已停止", issueBoardId))
	}
}

// handleBoardMessage 处理单条问题看板消息
func (bus *IssueMessageBus) handleBoardMessage(board interfaces.IIssueBoard, message interfaces.IIssueBoardSessionMessage) {
	if bus.logger != nil {
		bus.logger.Debug(fmt.Sprintf("[IssueMessageBus] 处理看板消息, board: %s, message: %s, 订阅者: %d",
			board.IssueBoardId, message.MessageId, len(board.Subscribes)))
	}

	stacks := bus.userContext.GetIssureBoardExecuteStack()
	boardStacks := stacks[board.IssueBoardId]
	if boardStacks == nil {
		if bus.logger != nil {
			bus.logger.Error(fmt.Sprintf("[IssueMessageBus] 看板 %s 没有执行堆栈", board.IssueBoardId), nil)
		}
		return
	}

	for _, subscriber := range board.Subscribes {
		// 查找对应的执行堆栈
		for _, boardInfo := range boardStacks {
			if boardInfo.RunAgentInfo.Name == subscriber.Name && boardInfo.RunAgentInfo.Type == subscriber.Type {
				runner := NewRunner(bus.userContext)
				if bus.onRunnerCreated != nil {
					bus.onRunnerCreated(board.IssueBoardId, runner)
				}
				runner.Run(&boardInfo.Stack, message, subscriber.Name)
				break
			}
		}
	}
}
