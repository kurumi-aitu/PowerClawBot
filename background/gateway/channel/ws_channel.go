package channel

import (
	"fmt"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/utils"
	"power-claw-bot/jsonrpc_transport"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

// AuthError 认证错误
type AuthError struct {
	// 错误代码
	Code string
	// 错误消息
	Message string
}

// Error 实现 error 接口
func (e *AuthError) Error() string {
	return fmt.Sprintf("%s: %s", e.Code, e.Message)
}

// GetCode 获取错误代码，实现 RPCErrorCoder 接口
func (e *AuthError) GetCode() interface{} {
	return e.Code
}

// GetMessage 获取错误消息，实现 RPCErrorCoder 接口
func (e *AuthError) GetMessage() string {
	return e.Message
}

// WebSocketChannel WebSocket 消息通道
type WebSocketChannel struct {
	// 通道唯一标识
	id string
	// JSON-RPC 传输通道
	transport *jsonrpc_transport.WebSocketTransportServer
	// 会话 ID
	sessionId string
	// 用户信息
	user *interfaces.IUser
	// 访问令牌
	accessToken string
	// 配置
	config interfaces.IPowerClawConfig
	// 日志记录器
	logger interfaces.ILogger
	// 用户管理器
	userManager interfaces.IUserManager
	// 消息中间件
	messageMiddleware interfaces.IMessageOrientedMiddleware
	// 工作流上下文管理器
	contextManager interfaces.IWorkflowPromptContextManager
	// 消息运行器
	messageRunner interfaces.IMessageRunner
	// 互斥锁
	mu sync.Mutex
	// 是否已关闭
	closed bool
}

// NewWebSocketChannel 创建 WebSocket 消息通道
func NewWebSocketChannel(conn *websocket.Conn, token string, sessionId string) *WebSocketChannel {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	userManager := serverids.GetUserManager()
	messageMiddleware := serverids.GetMessageOrientedMiddleware()
	contextManager := serverids.GetWorkflowPromptContextManager()
	messageRunner := serverids.GetMessageRunner()

	ch := &WebSocketChannel{
		id:                uuid.New().String(),
		sessionId:         sessionId,
		accessToken:       token,
		config:            config,
		logger:            logger,
		userManager:       userManager,
		messageMiddleware: messageMiddleware,
		contextManager:    contextManager,
		messageRunner:     messageRunner,
	}

	// 创建 JSON-RPC 传输通道
	ch.transport = jsonrpc_transport.NewWebSocketTransportServer("WebSocketChannel", conn)

	// 注册处理方法（使用固定参数形式）
	ch.transport.RegisterHandler("messageChannel/handleAuth", ch.handleAuth)
	ch.transport.RegisterHandler("messageChannel/fromWebUserMessage", ch.handleFromWebUserMessage)
	ch.transport.RegisterHandler("messageChannel/fromIssueBoardMessage", ch.handleFromIssueBoardMessage)
	ch.transport.RegisterHandler("messageChannel/onPong", ch.handleOnPong)
	ch.transport.RegisterHandler("messageChannel/startNewSession", ch.handleStartNewSession)
	ch.transport.RegisterHandler("messageChannel/startChannel", ch.handleStartChannel)
	ch.transport.RegisterHandler("onWeb/terminateSession", ch.handleTerminateSession)
	ch.transport.RegisterHandler("onWeb/terminateIssueBoard", ch.handleTerminateIssueBoard)
	ch.transport.RegisterHandler("messageChannel/switchToHistory", ch.handleSwitchToHistory)

	// 设置关闭事件
	ch.transport.OnCloseEvent = func() {
		ch.onClose()
	}

	return ch
}

// GetId 获取消息通道唯一标识
func (ch *WebSocketChannel) GetId() string {
	return ch.id
}

// StartChannel 启动消息通道
func (ch *WebSocketChannel) StartChannel() error {
	if ch.messageMiddleware != nil && ch.sessionId != "" {
		_, err := ch.messageMiddleware.RegisterMessageChannel(ch.sessionId, ch)
		if err != nil {
			return fmt.Errorf("注册消息通道失败: %w", err)
		}
	}
	ch.logger.Info("[WebSocketChannel] %s 启动消息通道, sessionId: %s", ch.id, ch.sessionId)
	return nil
}

// OnEvent 处理消息事件
func (ch *WebSocketChannel) OnEvent(event messages.ChannelMessageEvent) error {
	switch event.Type {
	case enums.ChannelMessageTypeUserMessage:
		return ch.sendNotification("onWeb/userMessage", event.Data)
	case enums.ChannelMessageTypeAskAgentMessage:
		return ch.sendNotification("onWeb/askAgentMessage", event.Data)
	case enums.ChannelMessageTypeAskUserMessage:
		return ch.sendNotification("onWeb/askUserMessage", event.Data)
	case enums.ChannelMessageTypeUserAnswer:
		return ch.sendNotification("onWeb/userAnswer", event.Data)
	case enums.ChannelMessageTypeAssistantMessage:
		return ch.sendNotification("onWeb/assistantMessage", event.Data)
	case enums.ChannelMessageTypeDone:
		return ch.sendNotification("onWeb/done", event.Data)
	case enums.ChannelMessageTypeError:
		return ch.sendNotification("onWeb/error", event.Data)
	case enums.ChannelMessageTypeIssueBoardReplyMessage:
		return ch.sendNotification("onWeb/issueBoardReplyMessage", event.Data)
	case enums.ChannelMessageTypeOnceDone:
		return ch.sendNotification("onWeb/agentDone", event.Data)
	case enums.ChannelMessageTypeToolCallBefore:
		return ch.sendNotification("onWeb/toolCallBefore", event.Data)
	case enums.ChannelMessageTypeToolCallFailed:
		return ch.sendNotification("onWeb/toolCallFailed", event.Data)
	case enums.ChannelMessageTypeToolCallSuccess:
		return ch.sendNotification("onWeb/toolCallSuccess", event.Data)
	case enums.ChannelMessageTypeUpdateAgentTokens:
		return ch.sendNotification("onWeb/updateAgentTokens", event.Data)
	case enums.ChannelMessageTypeThinkingType:
		return ch.sendNotification("onWeb/thinkingMessage", event.Data)
	case enums.ChannelMessageTypeThinkingDone:
		return ch.sendNotification("onWeb/thinkingDone", event.Data)
	}
	return nil
}

// handleAuth 处理认证请求
func (ch *WebSocketChannel) handleAuth(accessToken string, sessionId string) (interface{}, error) {
	if accessToken == "" {
		return map[string]interface{}{
			"success": false,
			"code":    "TOKEN_MISSING",
			"message": "必须传入访问令牌",
		}, nil
	}

	// 验证 JWT token
	payload, err := utils.VerifyToken(accessToken)
	if err != nil {
		ch.logger.Error("[WebSocketChannel] 认证失败: %v", err)
		code := "AUTH_FAILED"
		message := "认证失败: " + err.Error()
		if err.Error() == "token is expired" {
			code = "TOKEN_EXPIRED"
			message = "令牌已过期，请重新登录"
		} else if err.Error() == "invalid token" {
			code = "TOKEN_INVALID"
			message = "令牌无效，请重新登录"
		}
		return map[string]interface{}{
			"success": false,
			"code":    code,
			"message": message,
		}, nil
	}

	// 获取用户信息
	user, err := ch.userManager.GetUser(payload.Username)
	if err != nil || user == nil {
		return map[string]interface{}{
			"success": false,
			"code":    "USER_NOT_FOUND",
			"message": "用户不存在",
		}, nil
	}
	ch.user = user

	// 如果传入了 sessionId，则使用指定的会话
	if sessionId != "" {
		ch.sessionId = sessionId
		ch.logger.Info("[WebSocketChannel] 使用指定的会话: %s", sessionId)
	}

	// 获取或创建工作流会话
	if err := ch.getOrCreateWorkflowSession(); err != nil {
		ch.logger.Error("[WebSocketChannel] 获取会话失败: %v", err)
		return map[string]interface{}{
			"success": false,
			"code":    "SESSION_ERROR",
			"message": err.Error(),
		}, nil
	}

	// 启动会话服务
	if ch.messageRunner != nil {
		if err := ch.messageRunner.StartSessionService(ch.user.Username, ch.sessionId); err != nil {
			return map[string]interface{}{
				"success": false,
				"code":    "SERVICE_ERROR",
				"message": "启动会话服务失败: " + err.Error(),
			}, nil
		}
	}

	ch.logger.Info("[WebSocketChannel] 用户认证成功: %s, sessionId: %s, id: %s", ch.user.Username, ch.sessionId, ch.id)

	// 检查当前会话是否处于运行中
	isRunning := false
	if ch.messageRunner != nil {
		sessionRuntime, err := ch.messageRunner.GetSessionRuntime(ch.user.Username, ch.sessionId)
		if err == nil && sessionRuntime != nil && (*sessionRuntime).GetState() == enums.WorkflowStateRunning {
			isRunning = true
		}
	}

	return map[string]interface{}{
		"success":   true,
		"sessionId": ch.sessionId,
		"isRunning": isRunning,
		"message":   "认证成功",
	}, nil
}

// handleFromWebUserMessage 处理用户消息
func (ch *WebSocketChannel) handleFromWebUserMessage(message string, agent interfaces.RunAgentInfo, documents []messages.DocumentInfo, knowledgeIds []string) (interface{}, error) {
	if ch.user == nil {
		return nil, fmt.Errorf("未认证")
	}

	if ch.sessionId == "" {
		return nil, fmt.Errorf("未指定会话ID")
	}

	if message == "" {
		return nil, fmt.Errorf("消息内容不能为空")
	}

	// 解析智能体参数
	agentName := agent.Name
	if agentName == "" {
		agentName = "main"
		if ch.user.Agent != "" {
			agentName = ch.user.Agent
		}
	}

	if agent.Type == "" {
		agent.Type = interfaces.RunAgentTypeAgent
	}

	// 创建会话消息
	session := interfaces.AgentOrGroupSessionMessage{
		MessageSession: interfaces.MessageSession{
			SessionId:    ch.sessionId,
			NewMessage:   message,
			Documents:    documents,
			From:         interfaces.MessageFromChannelTypeWeb,
			MessageId:    fmt.Sprintf("%s-%d", ch.sessionId, time.Now().UnixMilli()),
			KnowledgeIds: knowledgeIds,
			User: interfaces.MessageSessionUser{
				Id:       ch.user.Id,
				Username: ch.user.Username,
				Role:     ch.user.Role,
				Agent:    ch.user.Agent,
			},
			CreateTime: time.Now().UnixMilli(),
		},
		RunAgentInfo: agent,
	}

	// 通过消息引擎处理
	if ch.messageRunner != nil {
		go func() {
			if err := ch.messageRunner.RunSessionMessage(session); err != nil {
				ch.logger.Error(fmt.Sprintf("[WebSocketChannel] 消息处理错误: %v", err))
				ch.sendNotification("onWeb/error", messages.ErrorEventData{
					Error:     fmt.Sprintf("消息处理失败: %v", err),
					AgentName: agentName,
				})
			}
		}()
	}

	return map[string]interface{}{
		"success": true,
	}, nil
}

// handleFromIssueBoardMessage 处理问题看板消息
func (ch *WebSocketChannel) handleFromIssueBoardMessage(message string, issueBoardId string, documents []messages.DocumentInfo) (interface{}, error) {
	if ch.user == nil {
		return nil, fmt.Errorf("未认证")
	}

	if ch.sessionId == "" {
		return nil, fmt.Errorf("未指定会话ID")
	}

	if issueBoardId == "" {
		return nil, fmt.Errorf("问题看板ID无效")
	}

	// 创建问题看板会话消息
	session := interfaces.IIssueBoardSessionMessage{
		MessageSession: interfaces.MessageSession{
			SessionId:  ch.sessionId,
			NewMessage: message,
			Documents:  documents,
			From:       interfaces.MessageFromChannelTypeMessageBoard,
			MessageId:  fmt.Sprintf("%s-%d", ch.sessionId, time.Now().UnixMilli()),
			User: interfaces.MessageSessionUser{
				Id:       ch.user.Id,
				Username: ch.user.Username,
				Role:     ch.user.Role,
				Agent:    ch.user.Agent,
			},
			CreateTime: time.Now().UnixMilli(),
		},
		IssueBoardId: issueBoardId,
		RunTime:      time.Now().UnixMilli(),
	}

	// 通过消息引擎处理
	if ch.messageRunner != nil {
		go func() {
			if err := ch.messageRunner.RunSessionMessage(session); err != nil {
				ch.logger.Error(fmt.Sprintf("[WebSocketChannel] 问题看板消息处理错误: %v", err))
			}
		}()
	}

	return map[string]interface{}{
		"success": true,
	}, nil
}

// handleOnPong 处理心跳响应
func (ch *WebSocketChannel) handleOnPong() (interface{}, error) {
	return true, nil
}

// handleStartNewSession 开始新会话
func (ch *WebSocketChannel) handleStartNewSession() (interface{}, error) {
	if ch.user == nil {
		return map[string]interface{}{
			"success":   false,
			"sessionId": ch.sessionId,
			"message":   "未认证",
		}, nil
	}

	oldSessionId := ch.sessionId

	// 创建新会话上下文
	if ch.contextManager != nil {
		ctx, err := ch.contextManager.CreateContext(ch.user.Username)
		if err != nil {
			return map[string]interface{}{
				"success":   false,
				"sessionId": ch.sessionId,
				"message":   "创建新会话失败: " + err.Error(),
			}, nil
		}
		if err := ch.contextManager.SaveContext(ctx); err != nil {
			return map[string]interface{}{
				"success":   false,
				"sessionId": ch.sessionId,
				"message":   "保存会话失败: " + err.Error(),
			}, nil
		}
		ch.sessionId = ctx.GetSessionId()
	}

	// 注册新会话消息通道
	if ch.messageMiddleware != nil {
		ch.messageMiddleware.RegisterMessageChannel(ch.sessionId, ch)
	}

	// 只注销当前通道在旧会话中的注册，不影响其他连接
	if oldSessionId != "" && ch.messageMiddleware != nil {
		ch.messageMiddleware.UnregisterSingleChannel(oldSessionId, ch.id)
	}

	// 停止旧会话服务
	if oldSessionId != "" && ch.messageRunner != nil {
		go ch.messageRunner.StopSessionService(ch.user.Username, oldSessionId)
	}

	// 启动新会话服务
	if ch.messageRunner != nil {
		if err := ch.messageRunner.StartSessionService(ch.user.Username, ch.sessionId); err != nil {
			return map[string]interface{}{
				"success":   false,
				"sessionId": ch.sessionId,
				"message":   "启动会话服务失败: " + err.Error(),
			}, nil
		}
	}

	return map[string]interface{}{
		"success":   true,
		"sessionId": ch.sessionId,
		"message":   "新的会话已成功创建",
	}, nil
}

// handleStartChannel 启动通道
func (ch *WebSocketChannel) handleStartChannel() (interface{}, error) {
	if err := ch.StartChannel(); err != nil {
		return map[string]interface{}{
			"success": false,
			"message": "启动通道失败: " + err.Error(),
		}, nil
	}
	return map[string]interface{}{
		"success": true,
	}, nil
}

// handleTerminateSession 终止会话
func (ch *WebSocketChannel) handleTerminateSession() (interface{}, error) {
	ch.logger.Info(fmt.Sprintf("[WebSocketChannel] 终止智能体或组: %s", ch.sessionId))
	ch.messageRunner.TerminalRunner(ch.user.Username, ch.sessionId, interfaces.MessageRunChannelTypeRunAgentOrGroup)
	return nil, nil
}

// handleTerminateIssueBoard 终止问题看板
func (ch *WebSocketChannel) handleTerminateIssueBoard(issureBoardId string) (interface{}, error) {
	ch.logger.Info(fmt.Sprintf("[WebSocketChannel] 终止问题看板: %s", issureBoardId))
	ch.messageRunner.TerminalRunner(ch.user.Username, ch.sessionId, interfaces.MessageRunChannelTypePublishIssureBoardMessage)
	return nil, nil
}

// handleSwitchToHistory 切换到历史会话
func (ch *WebSocketChannel) handleSwitchToHistory(targetSessionId string) (interface{}, error) {
	if ch.user == nil {
		return map[string]interface{}{
			"success": false,
			"message": "未认证",
		}, nil
	}

	if targetSessionId == "" {
		return map[string]interface{}{
			"success": false,
			"message": "目标会话ID不能为空",
		}, nil
	}

	oldSessionId := ch.sessionId

	// 只注销当前通道在旧会话中的注册，不影响其他连接
	if oldSessionId != "" && ch.messageMiddleware != nil {
		ch.messageMiddleware.UnregisterSingleChannel(oldSessionId, ch.id)
	}

	// 更新当前 sessionId
	ch.sessionId = targetSessionId

	// 注册新会话消息通道
	if ch.messageMiddleware != nil {
		ch.messageMiddleware.RegisterMessageChannel(ch.sessionId, ch)
	}

	// 停止旧会话服务
	if oldSessionId != "" && ch.messageRunner != nil {
		go ch.messageRunner.StopSessionService(ch.user.Username, oldSessionId)
	}

	// 启动新会话服务
	if ch.messageRunner != nil {
		if err := ch.messageRunner.StartSessionService(ch.user.Username, ch.sessionId); err != nil {
			return map[string]interface{}{
				"success": false,
				"message": "切换会话失败: " + err.Error(),
			}, nil
		}
	}

	return map[string]interface{}{
		"success":   true,
		"sessionId": ch.sessionId,
		"message":   "切换会话成功",
	}, nil
}

// getOrCreateWorkflowSession 获取或创建工作流会话
func (ch *WebSocketChannel) getOrCreateWorkflowSession() error {
	// 如果已指定 sessionId，验证该会话是否存在
	if ch.sessionId != "" && ch.contextManager != nil {
		// 尝试获取指定的会话上下文
		ctx, err := ch.contextManager.GetContext(ch.sessionId)
		if err != nil || ctx == nil {
			// 会话不存在，返回错误
			return fmt.Errorf("指定的会话不存在: %s", ch.sessionId)
		}
		// 会话存在，直接使用
		ch.logger.Info("[WebSocketChannel] 使用指定的会话: %s", ch.sessionId)
		return nil
	}

	// 未指定 sessionId，获取用户最新会话或创建新会话
	if ch.sessionId == "" && ch.contextManager != nil {
		sessionId, err := ch.contextManager.GetUserLatestSession(ch.user.Username)
		if err != nil {
			return err
		}
		if sessionId != nil {
			ch.sessionId = *sessionId
		}
	}

	if ch.sessionId == "" && ch.contextManager != nil {
		ctx, err := ch.contextManager.CreateContext(ch.user.Username)
		if err != nil {
			return err
		}
		if err := ch.contextManager.SaveContext(ctx); err != nil {
			return err
		}
		ch.sessionId = ctx.GetSessionId()
	}

	return nil
}

// sendNotification 发送通知消息到前端
func (ch *WebSocketChannel) sendNotification(method string, args ...interface{}) error {
	// 使用通知方式发送，不需要响应
	return ch.transport.SendNotification(method, args)
}

// onClose 连接关闭处理
func (ch *WebSocketChannel) onClose() {
	ch.mu.Lock()
	if ch.closed {
		ch.mu.Unlock()
		return
	}
	ch.closed = true
	ch.mu.Unlock()

	ch.logger.Info(fmt.Sprintf("[WebSocketChannel] %s 连接关闭", ch.id))

	// 只注销当前通道，不影响同一会话的其他连接
	if ch.sessionId != "" && ch.messageMiddleware != nil {
		ch.messageMiddleware.UnregisterSingleChannel(ch.sessionId, ch.id)
	}
}

// IsActive 检查连接是否活跃
func (ch *WebSocketChannel) IsActive() bool {
	ch.mu.Lock()
	defer ch.mu.Unlock()
	return !ch.closed
}
