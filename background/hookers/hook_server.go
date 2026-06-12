package hookers

import (
	"fmt"
	"net"
	"sync"
	"time"

	"power-claw-bot/common/interfaces"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

// HookServerManager 钩子服务器管理器
// 负责启动 gRPC 服务器、处理客户端连接、管理子进程
type HookServerManager struct {
	server             *grpc.Server
	listener           net.Listener
	config             interfaces.IPowerClawConfig
	logger             interfaces.ILogger
	messageHookManager *MessageHookManager
	tenantHookManager  *TenantHookManager
	connectedClients   map[string]*ConnectedClientInfo // id -> 客户端信息
	mu                 sync.Mutex
	started            bool
}

// NewHookServerManager 创建钩子服务器管理器
func NewHookServerManager(config interfaces.IPowerClawConfig, logger interfaces.ILogger) *HookServerManager {
	return &HookServerManager{
		config:           config,
		logger:           logger,
		connectedClients: make(map[string]*ConnectedClientInfo),
	}
}

// SetMessageHookManager 设置消息钩子管理器
func (s *HookServerManager) SetMessageHookManager(manager *MessageHookManager) {
	s.messageHookManager = manager
}

// SetTenantHookManager 设置租户钩子管理器
func (s *HookServerManager) SetTenantHookManager(manager *TenantHookManager) {
	s.tenantHookManager = manager
}

// Start 启动钩子服务器
func (s *HookServerManager) Start() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.started {
		return fmt.Errorf("钩子服务器已经启动")
	}

	// 启动 TCP Server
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

// Register 客户端注册方法（实现 HookRegistryServer 接口）
// 通过流式通信获取客户端的 HookCategory、Id、HookType 等信息
// 根据 HookCategory + Id 的方式获取对应的 hooker 实例
func (s *HookServerManager) Register(stream hookproto.HookRegistry_RegisterServer) error {
	// 接收客户端注册信息
	req, err := stream.Recv()
	if err != nil {
		return fmt.Errorf("接收注册信息失败: %w", err)
	}

	clientId := req.Id
	hookCategory := req.HookCategory // 钩子分类（message/tenant）
	hookType := req.HookType         // 钩子类型（grpc/goPlugin/webhook）
	clientName := req.Name

	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("[HookServerManager] 客户端注册: id=%s, hookCategory=%s, hookType=%s, name=%s", clientId, hookCategory, hookType, clientName))
	}

	// 根据 hookCategory 查找对应的 Manager，获取 hooker 实例
	var hooker interface{}
	var found bool

	switch HookCategory(hookCategory) {
	case HookCategoryMessage:
		if s.messageHookManager == nil {
			return stream.Send(&hookproto.RegisterResponse{
				Success: false,
				Error:   "消息钩子管理器未初始化",
			})
		}
		hooker, found = s.messageHookManager.GetHooker(clientId)
		if !found {
			return stream.Send(&hookproto.RegisterResponse{
				Success: false,
				Error:   fmt.Sprintf("未找到消息钩子: %s", clientId),
			})
		}

	case HookCategoryTenant:
		if s.tenantHookManager == nil {
			return stream.Send(&hookproto.RegisterResponse{
				Success: false,
				Error:   "租户钩子管理器未初始化",
			})
		}
		hooker, found = s.tenantHookManager.GetHooker(clientId)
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

	// 判断类型是否是 GRPC 的实现类，如果是则转换类型调用对应的 SetConn 方法设置连接对象
	if HookType(hookType) == HookTypeGrpc {
		if grpcHooker, ok := hooker.(IGrpcHooker); ok {
			// TODO: 需要从注册信息中获取客户端地址，建立到客户端的 gRPC 连接
			// conn, err := grpc.NewClient(endpoint, grpc.WithTransportCredentials(insecure.NewCredentials()))
			// if err != nil {
			//     return stream.Send(&hookproto.RegisterResponse{
			//         Success: false,
			//         Error:   fmt.Sprintf("连接客户端失败: %v", err),
			//     })
			// }
			// grpcHooker.SetConn(conn)
			_ = grpcHooker
			if s.logger != nil {
				s.logger.Info(fmt.Sprintf("[HookServerManager] 钩子 %s 是 gRPC 类型，需要建立到客户端的连接", clientId))
			}
		}
	}

	// 记录已连接客户端
	s.mu.Lock()
	s.connectedClients[clientId] = &ConnectedClientInfo{
		Id:           clientId,
		HookCategory: HookCategory(hookCategory),
		HookType:     HookType(hookType),
		Name:         clientName,
		ConnectedAt:  time.Now().UnixMilli(),
	}
	s.mu.Unlock()

	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("[HookServerManager] 客户端 %s 注册成功", clientId))
	}

	// 发送注册成功响应
	if err := stream.Send(&hookproto.RegisterResponse{
		Success: true,
	}); err != nil {
		return err
	}

	// 监控连接，阻塞等待连接断开
	<-stream.Context().Done()

	// 连接断开
	s.mu.Lock()
	delete(s.connectedClients, clientId)
	s.mu.Unlock()

	if s.logger != nil {
		s.logger.Warn(fmt.Sprintf("[HookServerManager] 钩子 %s 连接断开", clientId))
	}

	// 尝试重启
	if err := s.restartHook(clientId, hookCategory); err != nil {
		if s.logger != nil {
			s.logger.Error(fmt.Sprintf("[HookServerManager] 钩子 %s 重启失败", clientId), err)
		}
	}

	return nil
}

// restartHook 重启钩子
func (s *HookServerManager) restartHook(clientId string, hookCategory string) error {
	switch HookCategory(hookCategory) {
	case HookCategoryMessage:
		if s.messageHookManager == nil {
			return fmt.Errorf("消息钩子管理器未初始化")
		}
		hooker, found := s.messageHookManager.GetHooker(clientId)
		if !found {
			return fmt.Errorf("未找到消息钩子: %s", clientId)
		}
		return hooker.Restart()

	case HookCategoryTenant:
		if s.tenantHookManager == nil {
			return fmt.Errorf("租户钩子管理器未初始化")
		}
		hooker, found := s.tenantHookManager.GetHooker(clientId)
		if !found {
			return fmt.Errorf("未找到租户钩子: %s", clientId)
		}
		return hooker.Restart()

	default:
		return fmt.Errorf("无效的 hookCategory: %s", hookCategory)
	}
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

// Stop 停止 gRPC 服务器
func (s *HookServerManager) Stop() {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.started {
		return
	}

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

// IsStarted 是否已启动
func (s *HookServerManager) IsStarted() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.started
}
