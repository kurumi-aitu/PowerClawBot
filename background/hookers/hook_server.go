package hookers

import (
	"fmt"
	"net"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"

	"power-claw-bot/common/interfaces"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

// HookServerManager 钩子服务器管理器
// 负责启动 gRPC 服务器、处理客户端连接、管理子进程
type HookServerManager struct {
	server          *grpc.Server
	listener        net.Listener
	config          interfaces.IPowerClawConfig
	logger          interfaces.ILogger
	messageHook     *MessageHookManager
	tenantHook      *TenantHookManager
	connectedClients map[string]*ConnectedClientInfo // id -> 客户端信息
	processes       map[string]*os.Process           // id -> 子进程
	mu              sync.Mutex
	started         bool
}

// NewHookServerManager 创建钩子服务器管理器
func NewHookServerManager(config interfaces.IPowerClawConfig, logger interfaces.ILogger, messageHook *MessageHookManager, tenantHook *TenantHookManager) *HookServerManager {
	return &HookServerManager{
		config:           config,
		logger:           logger,
		messageHook:      messageHook,
		tenantHook:       tenantHook,
		connectedClients: make(map[string]*ConnectedClientInfo),
		processes:        make(map[string]*os.Process),
	}
}

// Start 启动钩子服务器
// 按顺序执行：TCP Server → 扫描 → 创建实例 → 启动子程序
func (s *HookServerManager) Start() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.started {
		return fmt.Errorf("钩子服务器已经启动")
	}

	// 【第一步】启动 TCP Server
	if err := s.startGrpcServer(); err != nil {
		return err
	}

	// 【第二步】扫描 message hooks 并创建实例
	if err := s.initializeMessageHooks(); err != nil {
		s.logger.Error("[HookServerManager] 初始化消息钩子失败", err)
	}

	// 【第三步】扫描 tenant hooks 并创建实例
	if err := s.initializeTenantHooks(); err != nil {
		s.logger.Error("[HookServerManager] 初始化租户钩子失败", err)
	}

	// 【第四步】启动子程序
	s.startHookProcesses()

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

	// 创建 gRPC 服务器，注册 HookRegistry 服务
	s.server = grpc.NewServer()
	hookproto.RegisterHookRegistryServer(s.server, s)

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

// initializeMessageHooks 初始化消息钩子
func (s *HookServerManager) initializeMessageHooks() error {
	store := s.messageHook.GetHookStore()
	if store == nil {
		return nil
	}

	// 扫描并创建实例
	allHooks := store.GetAllHooks()
	for id, reg := range allHooks {
		if reg.HookType == HookTypeGrpc {
			// 创建 MessageGrpcHook 实例（无连接状态）
			grpcHook := NewMessageGrpcHook(reg.Id, string(reg.HookCategory), reg.Name)
			s.messageHook.AddGrpcHook(id, grpcHook)
			if s.logger != nil {
				s.logger.Info(fmt.Sprintf("[HookServerManager] 预创建消息 gRPC 钩子 %s (ID: %s)", reg.Name, id))
			}
		}
	}

	return nil
}

// initializeTenantHooks 初始化租户钩子
func (s *HookServerManager) initializeTenantHooks() error {
	store := s.tenantHook.GetHookStore()
	if store == nil {
		return nil
	}

	// 扫描并创建实例
	allHooks := store.GetAllHooks()
	for id, reg := range allHooks {
		if reg.HookType == HookTypeGrpc {
			// 创建 TenantGrpcHook 实例（无连接状态）
			grpcHook := NewTenantGrpcHook(reg.Id, string(reg.HookCategory), reg.Name)
			s.tenantHook.AddGrpcHook(id, grpcHook)
			if s.logger != nil {
				s.logger.Info(fmt.Sprintf("[HookServerManager] 预创建租户 gRPC 钩子 %s (ID: %s)", reg.Name, id))
			}
		}
	}

	return nil
}

// startHookProcesses 启动所有钩子的子进程
func (s *HookServerManager) startHookProcesses() {
	// 启动消息钩子子进程
	messageStore := s.messageHook.GetHookStore()
	if messageStore != nil {
		s.startProcessesFromStore(messageStore)
	}

	// 启动租户钩子子进程
	tenantStore := s.tenantHook.GetHookStore()
	if tenantStore != nil {
		s.startProcessesFromStore(tenantStore)
	}
}

// startProcessesFromStore 从存储中启动子进程
func (s *HookServerManager) startProcessesFromStore(store *HookStore) {
	allHooks := store.GetAllHooks()
	for id, reg := range allHooks {
		// 只启动 grpc 类型的钩子
		if reg.HookType != HookTypeGrpc {
			continue
		}

		// 检查是否有 command 字段
		if reg.Command == "" {
			if s.logger != nil {
				s.logger.Warn(fmt.Sprintf("[HookServerManager] 钩子 %s 没有配置 command，跳过启动", id))
			}
			continue
		}

		// 启动子进程
		if err := s.startProcess(id, reg); err != nil {
			if s.logger != nil {
				s.logger.Error(fmt.Sprintf("[HookServerManager] 启动钩子 %s 子进程失败", id), err)
			}
		}
	}
}

// startProcess 启动单个子进程
func (s *HookServerManager) startProcess(id string, reg *HookRegistration) error {
	// 解析命令
	command := reg.Command
	if command == "" {
		return fmt.Errorf("command 为空")
	}

	// 处理命令中的环境变量替换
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

	s.processes[id] = cmd.Process

	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("[HookServerManager] 钩子 %s 子进程已启动 (PID: %d)", id, cmd.Process.Pid))
	}

	// 等待子进程结束（非阻塞）
	go func() {
		if err := cmd.Wait(); err != nil {
			if s.logger != nil {
				s.logger.Warn(fmt.Sprintf("[HookServerManager] 钩子 %s 子进程已退出: %v", id, err))
			}
		}
		// 从进程列表中移除
		s.mu.Lock()
		delete(s.processes, id)
		s.mu.Unlock()
	}()

	return nil
}

// Register 客户端注册方法（实现 HookRegistryServer 接口）
func (s *HookServerManager) Register(stream hookproto.HookRegistry_RegisterServer) error {
	// 接收客户端注册信息
	req, err := stream.Recv()
	if err != nil {
		return fmt.Errorf("接收注册信息失败: %w", err)
	}

	clientId := req.Id
	hookCategory := req.HookCategory
	clientName := req.Name

	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("[HookServerManager] 客户端注册: id=%s, hookCategory=%s, name=%s", clientId, hookCategory, clientName))
	}

	// 根据 hookCategory 查找对应的 Manager
	var found bool
	switch HookCategory(hookCategory) {
	case HookCategoryMessage:
		_, found = s.messageHook.GetGrpcHook(clientId)
		if !found {
			return stream.Send(&hookproto.RegisterResponse{
				Success: false,
				Error:   fmt.Sprintf("未找到消息钩子: %s", clientId),
			})
		}
	case HookCategoryTenant:
		_, found = s.tenantHook.GetGrpcHook(clientId)
		if !found {
			return stream.Send(&hookproto.RegisterResponse{
				Success: false,
				Error:   fmt.Sprintf("未找到租户钩子: %s", clientId),
			})
		}
	default:
		return stream.Send(&hookproto.RegisterResponse{
			Success: false,
			Error:   fmt.Sprintf("无效的 hookCategory: %s", hookCategory),
		})
	}

	// 创建 gRPC 客户端连接
	// 注意：这里需要从 stream 中获取连接信息
	// 由于 gRPC stream 不直接暴露连接，我们需要使用其他方式
	// 这里假设客户端会主动建立连接

	// 记录已连接客户端
	s.mu.Lock()
	s.connectedClients[clientId] = &ConnectedClientInfo{
		Id:           clientId,
		HookCategory: HookCategory(hookCategory),
		Name:         clientName,
		ConnectedAt:  time.Now().UnixMilli(),
	}
	s.mu.Unlock()

	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("[HookServerManager] 客户端 %s 注册成功", clientId))
	}

	return stream.Send(&hookproto.RegisterResponse{
		Success: true,
	})
}

// GetConnectedClients 获取已连接的客户端列表
func (s *HookServerManager) GetConnectedClients() []ConnectedClientInfo {
	s.mu.Lock()
	defer s.mu.Unlock()

	result := make([]ConnectedClientInfo, 0, len(s.connectedClients))
	for _, info := range s.connectedClients {
		result = append(result, *info)
	}
	return result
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
	for id, process := range s.processes {
		if process == nil {
			continue
		}

		if s.logger != nil {
			s.logger.Info(fmt.Sprintf("[HookServerManager] 正在停止钩子 %s 子进程 (PID: %d)", id, process.Pid))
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
