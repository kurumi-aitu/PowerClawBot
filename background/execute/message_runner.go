package execute

import (
	"fmt"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"sync"
)

// MessageRunner 消息引擎运行器
type MessageRunner struct {
	// 工作流提示词上下文管理器
	workflowPromptContextManager interfaces.IWorkflowPromptContextManager
	// 会话运行时映射表
	sessionRuntimes map[string]interfaces.ISessionRuntime
	// 会话操作锁映射表
	sessionOperationLocks map[string]chan struct{}
	// 日志记录器
	logger interfaces.ILogger
	mu     sync.Mutex
}

// NewMessageRunner 创建消息引擎运行器
func NewMessageRunner() *MessageRunner {
	workflowPromptContextManager := serverids.GetWorkflowPromptContextManager()
	logger := serverids.GetLogger()

	return &MessageRunner{
		workflowPromptContextManager: workflowPromptContextManager,
		sessionRuntimes:              make(map[string]interfaces.ISessionRuntime),
		sessionOperationLocks:        make(map[string]chan struct{}),
		logger:                       logger,
	}
}

// getSessionKey 生成会话运行时的唯一键
func (mr *MessageRunner) getSessionKey(username string, sessionId string) string {
	return username + ":" + sessionId
}

// acquireOperationLock 获取会话操作锁
func (mr *MessageRunner) acquireOperationLock(key string) {
	mr.mu.Lock()
	lock, ok := mr.sessionOperationLocks[key]
	if !ok {
		lock = make(chan struct{}, 1)
		lock <- struct{}{}
		mr.sessionOperationLocks[key] = lock
	}
	mr.mu.Unlock()

	// 等待锁
	<-lock
}

// releaseOperationLock 释放会话操作锁
func (mr *MessageRunner) releaseOperationLock(key string) {
	mr.mu.Lock()
	lock, ok := mr.sessionOperationLocks[key]
	mr.mu.Unlock()

	if ok {
		select {
		case lock <- struct{}{}:
		default:
		}
	}
}

// StartSessionService 启动一个常驻的会话服务
func (mr *MessageRunner) StartSessionService(username string, sessionId string) error {
	key := mr.getSessionKey(username, sessionId)
	mr.acquireOperationLock(key)
	defer mr.releaseOperationLock(key)

	if _, ok := mr.sessionRuntimes[key]; ok {
		if mr.logger != nil {
			mr.logger.Warn(fmt.Sprintf("[MessageRunner] 会话服务已存在: %s", key))
		}
		return nil
	}

	if mr.logger != nil {
		mr.logger.Debug(fmt.Sprintf("[MessageRunner] 启动会话服务: %s", key))
	}

	// 创建新的会话运行时实例
	sessionRuntime := NewSessionRuntime()
	sessionRuntime.sessionId = sessionId
	sessionRuntime.username = username

	// 优先加载已存在的上下文，不存在则创建新的
	workflowContext, err := mr.workflowPromptContextManager.GetContext(sessionId)
	if err != nil || workflowContext == nil {
		if mr.logger != nil {
			mr.logger.Debug(fmt.Sprintf("[MessageRunner] 上下文不存在，创建新上下文: %s", key))
		}
		workflowContext, err = mr.workflowPromptContextManager.CreateContext(username)
		if err != nil {
			return fmt.Errorf("创建工作流上下文失败: %w", err)
		}
	}
	sessionRuntime.workflowContext = workflowContext

	// 保存到映射表
	mr.sessionRuntimes[key] = sessionRuntime
	if mr.logger != nil {
		mr.logger.Debug(fmt.Sprintf("[MessageRunner] 会话服务启动完成: %s", key))
	}

	// 异步运行服务
	go sessionRuntime.RunSession()

	return nil
}

// StopSessionService 停止一个常驻的会话服务
func (mr *MessageRunner) StopSessionService(username string, sessionId string) error {
	key := mr.getSessionKey(username, sessionId)
	mr.acquireOperationLock(key)
	defer mr.releaseOperationLock(key)

	sessionRuntime, ok := mr.sessionRuntimes[key]
	if !ok {
		if mr.logger != nil {
			mr.logger.Warn(fmt.Sprintf("[MessageRunner] 会话服务不存在: %s", key))
		}
		return nil
	}

	if mr.logger != nil {
		mr.logger.Debug(fmt.Sprintf("[MessageRunner] 停止会话服务: %s", key))
	}

	// 终止会话运行时
	sessionRuntime.StopSession()

	// 保存上下文
	if sessionRuntime.GetContext() != nil {
		mr.workflowPromptContextManager.SaveContext(sessionRuntime.GetContext())
	}

	// 从映射表中移除
	delete(mr.sessionRuntimes, key)
	if mr.logger != nil {
		mr.logger.Debug(fmt.Sprintf("[MessageRunner] 会话服务已停止: %s", key))
	}

	return nil
}

// GetSessionRuntime 获取会话运行时实例
func (mr *MessageRunner) GetSessionRuntime(username string, sessionId string) (*interfaces.ISessionRuntime, error) {
	key := mr.getSessionKey(username, sessionId)
	mr.mu.Lock()
	defer mr.mu.Unlock()

	sessionRuntime, ok := mr.sessionRuntimes[key]
	if !ok {
		return nil, nil
	}

	// 返回接口类型
	return &sessionRuntime, nil
}

// RunSessionMessage 运行一个消息会话
func (mr *MessageRunner) RunSessionMessage(message interfaces.IMessageSession) error {
	username := message.GetUser().Username
	sessionId := message.GetSessionId()
	key := mr.getSessionKey(username, sessionId)

	mr.acquireOperationLock(key)
	defer mr.releaseOperationLock(key)

	sessionRuntime, ok := mr.sessionRuntimes[key]
	if !ok {
		return fmt.Errorf("会话服务不存在: %s，请先调用 StartSessionService", key)
	}

	// 确保会话运行时处于可运行状态
	if sessionRuntime.GetState() == enums.WorkflowStateTerminated {
		return fmt.Errorf("会话服务已终止: %s", key)
	}

	return sessionRuntime.Run(message)
}

func (mr *MessageRunner) TerminalRunner(username string, sessionId string, messageType interfaces.MessageRunChannelType) error {
	key := mr.getSessionKey(username, sessionId)
	// mr.acquireOperationLock(key)
	// defer mr.releaseOperationLock(key)

	sessionRuntime, ok := mr.sessionRuntimes[key]
	if !ok {
		return fmt.Errorf("会话服务不存在: %s", key)
	}

	switch messageType {
	case interfaces.MessageRunChannelTypeRunAgentOrGroup:
		return sessionRuntime.TerminateAgentOrGroup()
	case interfaces.MessageRunChannelTypePublishIssureBoardMessage:
		return sessionRuntime.TerminateIssueBoard(sessionId)
	default:
		return fmt.Errorf("不支持的终端运行类型: %s", messageType)
	}
}
