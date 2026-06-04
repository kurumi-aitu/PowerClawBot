package execute

import (
	"fmt"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"sync"

)

// SessionRuntime 会话运行时
type SessionRuntime struct {
	// 会话 ID
	sessionId string
	// 用户名
	username string
	// 工作流上下文
	workflowContext interfaces.IUserWorkflowSessionContext
	// 配置
	config interfaces.IPowerClawConfig
	// 消息中间件
	messageMiddleware interfaces.IMessageOrientedMiddleware
	// 日志记录器
	logger interfaces.ILogger
	// 工作流上下文管理器
	workflowContextManager interfaces.IWorkflowPromptContextManager
	// 命令消息处理函数
	commandMessageHandle interfaces.IHandleCommandMessage
	// 智能体记忆系统
	agentMemorySystem interfaces.IAgentMemorySystem
	// 智能体管理器
	agentManager interfaces.IAgentManager
	// 消息总线管理器
	messageBus interfaces.IMessageBusManager
	// 会话状态
	state enums.WorkflowState
	// 当前主 Runner 实例
	mainRunner *Runner
	// 问题看板 Runner 映射表
	issueBoardRunners map[string][]*Runner
	// 是否正在运行消息（用于防止并发运行）
	isMessageRunning bool
	mu               sync.Mutex
}

// NewSessionRuntime 创建会话运行时
func NewSessionRuntime() *SessionRuntime {
	config := serverids.GetPowerClawConfig()
	messageMiddleware := serverids.GetMessageOrientedMiddleware()
	logger := serverids.GetLogger()
	workflowContextManager := serverids.GetWorkflowPromptContextManager()
	commandMessageHandle := serverids.GetHandleCommandMessage()
	agentMemorySystem := serverids.GetAgentMemorySystem()
	agentManager := serverids.GetAgentManager()
	messageBus := serverids.GetMessageBusManager()

	return &SessionRuntime{
		config:                 config,
		messageMiddleware:      messageMiddleware,
		logger:                 logger,
		workflowContextManager: workflowContextManager,
		commandMessageHandle:   commandMessageHandle,
		agentMemorySystem:      agentMemorySystem,
		agentManager:           agentManager,
		messageBus:             messageBus,
		state:                  enums.WorkflowStateRunning,
		issueBoardRunners:      make(map[string][]*Runner),
	}
}

// GetSessionId 获取会话 ID
func (sr *SessionRuntime) GetSessionId() string {
	return sr.sessionId
}

// GetUsername 获取用户名
func (sr *SessionRuntime) GetUsername() string {
	return sr.username
}

// GetContext 获取工作流上下文
func (sr *SessionRuntime) GetContext() interfaces.IUserWorkflowSessionContext {
	return sr.workflowContext
}

// GetMessageMiddleware 获取消息通道
func (sr *SessionRuntime) GetMessageMiddleware() interfaces.IMessageOrientedMiddleware {
	return sr.messageMiddleware
}

// GetState 获取会话状态
func (sr *SessionRuntime) GetState() enums.WorkflowState {
	return sr.state
}

// RunAgent 运行智能体
func (sr *SessionRuntime) RunAgent(stacks *[]messages.IWorkflowStack, stack messages.IWorkflowStack, agentContext interfaces.IAgentBuildMessageContext) (string, error) {
	runner := NewRunner(sr.workflowContext)
	return runner.runAgent(stacks, stack, agentContext), nil
}

// RunSession 运行会话服务
func (sr *SessionRuntime) RunSession() error {
	if sr.logger != nil {
		sr.logger.Debug(fmt.Sprintf("[SessionRuntime] 开始运行消息引擎，sessionId: %s", sr.sessionId))
	}

	// 获取工作流上下文管理器
	if sr.workflowContext == nil {
		ctx, err := sr.workflowContextManager.CreateContext(sr.sessionId)
		if err != nil {
			return fmt.Errorf("创建工作流上下文失败: %w", err)
		}
		sr.workflowContext = ctx
	}

	// 设置 IssueMessageBus 的 Runner 注册回调
	if sr.messageBus != nil {
		sr.messageBus.SetOnRunnerCreated(func(issueBoardId string, runner interface{}) {
			if r, ok := runner.(*Runner); ok {
				sr.registerIssueBoardRunner(issueBoardId, r)
			}
		})
	}

	if sr.mainRunner == nil {
		sr.mainRunner = NewRunner(sr.workflowContext)
	}

	sr.state = enums.WorkflowStateRunning

	return nil
}

// StopSession 终止会话服务
func (sr *SessionRuntime) StopSession() error {
	sr.state = enums.WorkflowStateFinished
	sr.terminateAgentOrGroup()

	// 停止所有问题看板执行
	sr.mu.Lock()
	sr.isMessageRunning = false
	for _, runners := range sr.issueBoardRunners {
		for _, runner := range runners {
			runner.Terminate()
		}
	}
	sr.mu.Unlock()

	return nil
}

// Run 追加消息到会话
func (sr *SessionRuntime) Run(message interfaces.IMessageSession) error {
	// 检查是否有消息正在运行
	sr.mu.Lock()
	if sr.isMessageRunning {
		sr.mu.Unlock()
		return fmt.Errorf("会话 %s 正在运行中，请等待当前会话运行结束或先终止当前会话", sr.sessionId)
	}
	sr.isMessageRunning = true
	sr.mu.Unlock()

	// 运行结束后重置标志
	defer func() {
		sr.mu.Lock()
		sr.isMessageRunning = false
		sr.mu.Unlock()
	}()

	// 如果是问题看板消息，发布到消息总线
	if message.GetFrom() == interfaces.MessageFromChannelTypeMessageBoard {
		issueBoardMessage := message.(interfaces.IIssueBoardSessionMessage)
		return sr.messageBus.Publish(issueBoardMessage)
	}

	// 获取要运行的智能体名称
	targetAgentName := message.GetRunAgentName(sr.agentManager)
	if targetAgentName == "" {
		return fmt.Errorf("无法获取运行的智能体名称，消息来源: %s, 消息内容: %s", message.GetFrom(), message.GetNewMessage())
	}

	// 运行智能体
	return sr.mainRunner.Run(sr.workflowContext.GetRunAgentOrGroupMessageStack(), message, targetAgentName)
}

// TerminateAgentOrGroup 终止智能体或智能体组的直接运行
func (sr *SessionRuntime) TerminateAgentOrGroup() error {
	return sr.terminateAgentOrGroup()
}

// terminateAgentOrGroup 终止智能体或群智能体运行
func (sr *SessionRuntime) terminateAgentOrGroup() error {
	if sr.logger != nil {
		sr.logger.Debug(fmt.Sprintf("[SessionRuntime] 终止智能体或群智能体运行, sessionId: %s", sr.sessionId))
	}
	if sr.mainRunner != nil {
		sr.mainRunner.Terminate()
	}
	return nil
}

// TerminateIssueBoard 终止问题看板的运行
func (sr *SessionRuntime) TerminateIssueBoard(issueBoardId string) error {
	if sr.logger != nil {
		sr.logger.Debug(fmt.Sprintf("[SessionRuntime] 终止问题看板运行, issueBoardId: %s, sessionId: %s", issueBoardId, sr.sessionId))
	}

	sr.mu.Lock()
	runners, ok := sr.issueBoardRunners[issueBoardId]
	if ok {
		delete(sr.issueBoardRunners, issueBoardId)
	}
	sr.mu.Unlock()

	if ok {
		for _, runner := range runners {
			runner.Terminate()
		}
	}

	return nil
}

// registerIssueBoardRunner 注册问题看板的 Runner 实例
func (sr *SessionRuntime) registerIssueBoardRunner(issueBoardId string, runner *Runner) {
	sr.mu.Lock()
	defer sr.mu.Unlock()

	runners := sr.issueBoardRunners[issueBoardId]
	runners = append(runners, runner)
	sr.issueBoardRunners[issueBoardId] = runners

	if sr.logger != nil {
		sr.logger.Debug(fmt.Sprintf("[SessionRuntime] 注册问题看板 Runner, issueBoardId: %s, 当前数量: %d", issueBoardId, len(runners)))
	}
}
