package hookers

import (
	"context"
	"fmt"
	"net"
	"os"
	"os/exec"
	"strings"
	"sync"

	"power-claw-bot/common/interfaces"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

// HookServerManager 钩子服务器管理器
// 负责启动 gRPC 服务器、启动钩子子进程、注册 MessageHookService 和 TenantHookService
type HookServerManager struct {
	server       *grpc.Server
	listener     net.Listener
	config       interfaces.IPowerClawConfig
	logger       interfaces.ILogger
	messageHook  *MessageHookManager
	tenantHook   *TenantHookManager
	processes    map[string]*os.Process // hookName -> 子进程
	mu           sync.Mutex
	started      bool
}

// NewHookServerManager 创建钩子服务器管理器
func NewHookServerManager(config interfaces.IPowerClawConfig, logger interfaces.ILogger, messageHook *MessageHookManager, tenantHook *TenantHookManager) *HookServerManager {
	return &HookServerManager{
		config:      config,
		logger:      logger,
		messageHook: messageHook,
		tenantHook:  tenantHook,
		processes:   make(map[string]*os.Process),
	}
}

// Start 启动 gRPC 服务器和钩子子进程
func (s *HookServerManager) Start() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.started {
		return fmt.Errorf("钩子服务器已经启动")
	}

	// 启动所有钩子子进程
	if err := s.startHookProcesses(); err != nil {
		s.logger.Error("[HookServerManager] 启动钩子子进程失败", err)
	}

	// 启动 gRPC 服务器
	if err := s.startGrpcServer(); err != nil {
		return err
	}

	s.started = true
	return nil
}

// startGrpcServer 启动 gRPC 服务器
func (s *HookServerManager) startGrpcServer() error {
	// 获取监听端口
	port := s.config.GetHookServerPort()
	if port <= 0 {
		port = 50051 // 默认端口
	}

	listenAddr := fmt.Sprintf(":%d", port)

	// 创建监听器
	listener, err := net.Listen("tcp", listenAddr)
	if err != nil {
		return fmt.Errorf("监听 %s 失败: %w", listenAddr, err)
	}

	s.listener = listener

	// 创建 gRPC 服务器
	s.server = grpc.NewServer()

	// 注册 MessageHookService（消息钩子服务）
	messageHookService := NewMessageHookServiceImpl(s.messageHook)
	hookproto.RegisterMessageHookServiceServer(s.server, messageHookService)
	if s.logger != nil {
		s.logger.Info("[HookServerManager] MessageHookService 已注册")
	}

	// 注册 TenantHookService（租户钩子服务）
	tenantHookService := NewTenantHookServiceImpl(s.tenantHook)
	hookproto.RegisterTenantHookServiceServer(s.server, tenantHookService)
	if s.logger != nil {
		s.logger.Info("[HookServerManager] TenantHookService 已注册")
	}

	// 启动服务器（非阻塞）
	go func() {
		if s.logger != nil {
			s.logger.Info(fmt.Sprintf("[HookServerManager] gRPC 服务器启动，监听地址: %s", listenAddr))
		}
		if err := s.server.Serve(listener); err != nil {
			if s.logger != nil {
				s.logger.Error("[HookServerManager] gRPC 服务器异常退出", err)
			}
		}
	}()

	return nil
}

// startHookProcesses 启动所有钩子的子进程
func (s *HookServerManager) startHookProcesses() error {
	// 启动消息钩子子进程
	messageHooks := s.messageHook.GetAllHookers()
	messageStore := s.messageHook.GetHookStore()
	s.startProcessesFromStore(messageStore, messageHooks)

	// 启动租户钩子子进程
	tenantHooks := s.tenantHook.GetAllHookers()
	tenantStore := s.tenantHook.GetHookStore()
	s.startProcessesFromStore(tenantStore, tenantHooks)

	return nil
}

// startProcessesFromStore 从存储中启动子进程
func (s *HookServerManager) startProcessesFromStore(store *HookStore, hookers map[string]IHooker) {
	if store == nil {
		return
	}

	allHooks := store.GetAllHooks()
	for name, reg := range allHooks {
		// 只启动 grpc 类型的钩子
		if reg.HookType != HookTypeGrpc {
			continue
		}

		// 检查是否有 command 字段
		if reg.Command == "" {
			if s.logger != nil {
				s.logger.Warn(fmt.Sprintf("[HookServerManager] 钩子 %s 没有配置 command，跳过启动", name))
			}
			continue
		}

		// 启动子进程
		if err := s.startProcess(name, reg); err != nil {
			if s.logger != nil {
				s.logger.Error(fmt.Sprintf("[HookServerManager] 启动钩子 %s 子进程失败", name), err)
			}
		}
	}
}

// startProcess 启动单个子进程
func (s *HookServerManager) startProcess(name string, reg *HookRegistration) error {
	// 解析命令
	command := reg.Command
	if command == "" {
		return fmt.Errorf("command 为空")
	}

	// 处理命令中的环境变量替换
	// 格式: ${ENV_VAR} 会被替换为环境变量的值
	command = os.ExpandEnv(command)

	// 分割命令和参数
	parts := strings.Fields(command)
	if len(parts) == 0 {
		return fmt.Errorf("command 格式无效: %s", command)
	}

	cmdName := parts[0]
	cmdArgs := parts[1:]

	// 创建命令
	cmd := exec.Command(cmdName, cmdArgs...)

	// 设置工作目录为钩子配置所在目录
	cmd.Dir = reg.ConfigPath

	// 继承父进程的环境变量
	cmd.Env = os.Environ()

	// 设置子进程的输出
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr

	// 启动子进程
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("启动子进程失败: %w", err)
	}

	s.processes[name] = cmd.Process

	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("[HookServerManager] 钩子 %s 子进程已启动 (PID: %d)", name, cmd.Process.Pid))
	}

	// 等待子进程结束（非阻塞）
	go func() {
		if err := cmd.Wait(); err != nil {
			if s.logger != nil {
				s.logger.Warn(fmt.Sprintf("[HookServerManager] 钩子 %s 子进程已退出: %v", name, err))
			}
		}
		// 从进程列表中移除
		s.mu.Lock()
		delete(s.processes, name)
		s.mu.Unlock()
	}()

	return nil
}

// Stop 停止 gRPC 服务器和所有子进程
func (s *HookServerManager) Stop() {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.started {
		return
	}

	// 停止所有子进程
	s.stopAllProcesses()

	// 停止 gRPC 服务器
	if s.server != nil {
		s.server.GracefulStop()
	}

	if s.listener != nil {
		s.listener.Close()
	}

	s.started = false
	if s.logger != nil {
		s.logger.Info("[HookServerManager] 钩子服务器已停止")
	}
}

// stopAllProcesses 停止所有子进程
func (s *HookServerManager) stopAllProcesses() {
	for name, process := range s.processes {
		if process == nil {
			continue
		}

		if s.logger != nil {
			s.logger.Info(fmt.Sprintf("[HookServerManager] 正在停止钩子 %s 子进程 (PID: %d)", name, process.Pid))
		}

		// 强制杀死子进程
		if err := process.Kill(); err != nil {
			s.logger.Error(fmt.Sprintf("[HookServerManager] 杀死子进程失败: %v", err), err)
		}
	}

	// 清空进程列表
	s.processes = make(map[string]*os.Process)
}

// IsStarted 是否已启动
func (s *HookServerManager) IsStarted() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.started
}

// MessageHookServiceImpl 消息钩子 gRPC 服务实现
// 实现 hookproto.MessageHookServiceServer 接口
type MessageHookServiceImpl struct {
	hookproto.MessageHookServiceServer
	manager *MessageHookManager
}

// NewMessageHookServiceImpl 创建消息钩子服务实例
func NewMessageHookServiceImpl(manager *MessageHookManager) *MessageHookServiceImpl {
	return &MessageHookServiceImpl{manager: manager}
}

// BeforeSessionMessage SessionMessage 运行前钩子
func (s *MessageHookServiceImpl) BeforeSessionMessage(ctx context.Context, req *hookproto.UserSessionContext) (*hookproto.HookResponse, error) {
	// 转换为内部类型并调用管理器
	userSessionCtx := &UserSessionContext{
		SessionId:   req.SessionId,
		Title:       req.Title,
		Message:     req.Message,
		TokensUsage: req.TokensUsage,
	}
	userSessionCtx.User.Id = req.User.Id
	userSessionCtx.User.Username = req.User.Username
	userSessionCtx.User.Role = req.User.Role
	userSessionCtx.User.TenantId = req.User.TenantId

	// 调用所有匹配的钩子
	hooks := s.manager.findMatchingHooks(HookTriggerBeforeSessionMessage, "")
	for _, hooker := range hooks {
		if err := hooker.BeforeSessionMessage(userSessionCtx); err != nil {
			return &hookproto.HookResponse{
				Error: err.Error(),
			}, nil
		}
	}

	return &hookproto.HookResponse{}, nil
}

// AfterSessionMessage SessionMessage 运行后钩子
func (s *MessageHookServiceImpl) AfterSessionMessage(ctx context.Context, req *hookproto.UserSessionContext) (*hookproto.HookResponse, error) {
	// 转换为内部类型
	userSessionCtx := &UserSessionContext{
		SessionId:   req.SessionId,
		Title:       req.Title,
		Message:     req.Message,
		TokensUsage: req.TokensUsage,
	}
	userSessionCtx.User.Id = req.User.Id
	userSessionCtx.User.Username = req.User.Username
	userSessionCtx.User.Role = req.User.Role
	userSessionCtx.User.TenantId = req.User.TenantId

	// 并行调用所有匹配的钩子
	hooks := s.manager.findMatchingHooks(HookTriggerAfterSessionMessage, "")
	var wg sync.WaitGroup
	for _, hooker := range hooks {
		wg.Add(1)
		go func(h IHooker) {
			defer wg.Done()
			h.AfterSessionMessage(userSessionCtx)
		}(hooker)
	}
	wg.Wait()

	return &hookproto.HookResponse{}, nil
}

// BeforeTool 工具调用前钩子
func (s *MessageHookServiceImpl) BeforeTool(ctx context.Context, req *hookproto.HookToolCallContext) (*hookproto.HookResponse, error) {
	// 转换为内部类型
	toolCtx := &HookToolCallContext{
		ToolName:  req.ToolName,
		Args:      req.Args,
		Result:    req.Result,
		SessionId: req.SessionId,
		Title:     req.Title,
	}

	// 调用所有匹配的钩子
	hooks := s.manager.findMatchingHooks(HookTriggerBeforeTool, req.ToolName)
	for _, hooker := range hooks {
		if err := hooker.BeforeTool(toolCtx); err != nil {
			return &hookproto.HookResponse{
				Error: err.Error(),
			}, nil
		}
	}

	return &hookproto.HookResponse{}, nil
}

// AfterTool 工具调用后钩子
func (s *MessageHookServiceImpl) AfterTool(ctx context.Context, req *hookproto.HookToolCallContext) (*hookproto.HookResponse, error) {
	// 转换为内部类型
	toolCtx := &HookToolCallContext{
		ToolName:  req.ToolName,
		Args:      req.Args,
		Result:    req.Result,
		SessionId: req.SessionId,
		Title:     req.Title,
	}

	// 并行调用所有匹配的钩子
	hooks := s.manager.findMatchingHooks(HookTriggerAfterTool, req.ToolName)
	var wg sync.WaitGroup
	for _, hooker := range hooks {
		wg.Add(1)
		go func(h IHooker) {
			defer wg.Done()
			h.AfterTool(toolCtx, req.Result)
		}(hooker)
	}
	wg.Wait()

	return &hookproto.HookResponse{}, nil
}

// TenantHookServiceImpl 租户钩子 gRPC 服务实现
// 实现 hookproto.TenantHookServiceServer 接口
type TenantHookServiceImpl struct {
	hookproto.TenantHookServiceServer
	manager *TenantHookManager
}

// NewTenantHookServiceImpl 创建租户钩子服务实例
func NewTenantHookServiceImpl(manager *TenantHookManager) *TenantHookServiceImpl {
	return &TenantHookServiceImpl{manager: manager}
}

// Authenticate 验证租户 token 并返回用户信息
func (s *TenantHookServiceImpl) Authenticate(ctx context.Context, req *hookproto.AuthenticateRequest) (*hookproto.AuthenticateResponse, error) {
	// 转换用户信息
	var userInfo interfaces.IUser
	if req.User != nil {
		userInfo = interfaces.IUser{
			Id:       req.User.Id,
			Username: req.User.Username,
			Role:     req.User.Role,
			TenantId: req.User.TenantId,
		}
	}

	// 调用管理器进行认证
	user, err := s.manager.Authenticate(req.Token, userInfo)
	if err != nil {
		return &hookproto.AuthenticateResponse{
			Success: false,
			Error:   err.Error(),
		}, nil
	}

	// 转换响应
	return &hookproto.AuthenticateResponse{
		Success: true,
		User: &hookproto.User{
			Id:        user.Id,
			Username:  user.Username,
			Role:      user.Role,
			IsEnabled: user.IsEnabled,
			TenantId:  user.TenantId,
		},
	}, nil
}
