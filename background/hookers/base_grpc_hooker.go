package hookers

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"power-claw-bot/common/interfaces"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

// BaseGrpcHooker gRPC 钩子基类
// 包含 MessageGrpcHooker 和 TenantGrpcHooker 的公共代码
type BaseGrpcHooker struct {
	Id         string   `json:"id"`
	HookType   string   `json:"hookType"`
	Name       string   `json:"name"`
	Ready      bool     `json:"ready"`
	HookPoints []string `json:"hookPoints"`
	Command    string   `json:"command"`
	ListenPort int      `json:"listenPort"`
	ConfigPath string   `json:"-"` // hook.yaml 配置文件路径

	Process *os.Process                    `json:"-"`
	Conn    *grpc.ClientConn               `json:"-"`
	Client  hookproto.HookExecutorClient   `json:"-"`
	Mu      sync.RWMutex                   `json:"-"`
	Logger  interfaces.ILogger             `json:"-"`
}

// NewBaseGrpcHooker 创建基类实例
func NewBaseGrpcHooker(reg *HookRegistration, logger interfaces.ILogger) BaseGrpcHooker {
	hookPoints := make([]string, len(reg.HookPoints))
	for i, point := range reg.HookPoints {
		hookPoints[i] = string(point)
	}

	return BaseGrpcHooker{
		Id:         reg.Id,
		HookType:   string(reg.HookType),
		Name:       reg.Name,
		Ready:      false,
		HookPoints: hookPoints,
		Command:    reg.Command,
		ListenPort: reg.ListenPort,
		ConfigPath: reg.ConfigPath,
		Logger:     logger,
	}
}

// GetId 获取钩子标识
func (h *BaseGrpcHooker) GetId() string {
	return h.Id
}

// GetHookType 获取钩子类型
func (h *BaseGrpcHooker) GetHookType() string {
	return h.HookType
}

// GetName 获取钩子名称
func (h *BaseGrpcHooker) GetName() string {
	return h.Name
}

// GetReady 获取钩子是否已准备就绪
func (h *BaseGrpcHooker) GetReady() bool {
	h.Mu.RLock()
	defer h.Mu.RUnlock()
	return h.Ready
}

// GetHookPoints 获取钩子作用点
func (h *BaseGrpcHooker) GetHookPoints() []string {
	return h.HookPoints
}

// Connect 连接到子模块 gRPC 服务器
func (h *BaseGrpcHooker) Connect() error {
	h.Mu.Lock()
	defer h.Mu.Unlock()

	if h.Conn != nil {
		return nil // 已连接
	}

	if h.ListenPort <= 0 {
		return fmt.Errorf("listenPort 未配置")
	}

	addr := fmt.Sprintf("localhost:%d", h.ListenPort)
	conn, err := grpc.NewClient(addr,
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithDefaultCallOptions(grpc.ForceCodec(hookproto.JSONCodec{})),
	)
	if err != nil {
		if h.Logger != nil {
			h.Logger.Error(fmt.Sprintf("[BaseGrpcHooker] 连接到 %s 失败: %s", addr, h.Name), err)
		}
		return fmt.Errorf("连接到 %s 失败: %w", addr, err)
	}

	h.Conn = conn
	h.Client = hookproto.NewHookExecutorClient(conn)
	h.Ready = true

	if h.Logger != nil {
		h.Logger.Info(fmt.Sprintf("[BaseGrpcHooker] 已连接到 %s (%s)", addr, h.Name))
	}

	return nil
}

// Disconnect 断开连接
func (h *BaseGrpcHooker) Disconnect() {
	h.Mu.Lock()
	defer h.Mu.Unlock()

	if h.Conn != nil {
		h.Conn.Close()
		h.Conn = nil
		h.Client = nil
		h.Ready = false

		if h.Logger != nil {
			h.Logger.Info(fmt.Sprintf("[BaseGrpcHooker] 已断开连接: %s", h.Name))
		}
	}
}

// Start 启动钩子（启动子进程 + 连接到子模块）
func (h *BaseGrpcHooker) Start() error {
	if h.Logger != nil {
		h.Logger.Info(fmt.Sprintf("[BaseGrpcHooker] 正在启动钩子: %s", h.Name))
	}

	// 1. 启动子进程（如果配置了 command）
	if h.Command != "" {
		if err := h.startProcess(); err != nil {
			return err
		}
		// 等待子模块就绪（健康检查重试机制）
		if err := h.waitForReady(10 * time.Second); err != nil {
			return fmt.Errorf("等待子模块就绪失败: %w", err)
		}
	}

	// 2. 连接到子模块 gRPC 服务器
	if err := h.Connect(); err != nil {
		return err
	}

	if h.Logger != nil {
		h.Logger.Info(fmt.Sprintf("[BaseGrpcHooker] 钩子启动成功: %s", h.Name))
	}

	return nil
}

// waitForReady 等待子模块就绪（健康检查重试机制）
// maxWait: 最大等待时间
func (h *BaseGrpcHooker) waitForReady(maxWait time.Duration) error {
	deadline := time.Now().Add(maxWait)
	retryInterval := 500 * time.Millisecond

	if h.Logger != nil {
		h.Logger.Info(fmt.Sprintf("[BaseGrpcHooker] 等待子模块就绪: %s (超时: %v)", h.Name, maxWait))
	}

	for time.Now().Before(deadline) {
		// 尝试连接
		if err := h.Connect(); err == nil {
			if h.Logger != nil {
				h.Logger.Info(fmt.Sprintf("[BaseGrpcHooker] 子模块已就绪: %s", h.Name))
			}
			return nil
		}

		// 检查子进程是否还在运行
		h.Mu.RLock()
		process := h.Process
		h.Mu.RUnlock()

		if process == nil {
			return fmt.Errorf("子进程已退出")
		}

		time.Sleep(retryInterval)
	}

	return fmt.Errorf("等待超时（%v）", maxWait)
}

// startProcess 启动子进程
func (h *BaseGrpcHooker) startProcess() error {
	// 解析 Command 字段
	command := h.Command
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

	if h.Logger != nil {
		h.Logger.Info(fmt.Sprintf("[BaseGrpcHooker] 启动子进程: %s (命令: %s)", h.Name, command))
	}

	// 创建命令
	cmd := exec.Command(cmdName, cmdArgs...)

	// 设置工作目录为 hook.yaml 所在的目录
	if h.ConfigPath != "" {
		workDir := filepath.Dir(h.ConfigPath)
		cmd.Dir = workDir
		if h.Logger != nil {
			h.Logger.Debug(fmt.Sprintf("[BaseGrpcHooker] 工作目录: %s", workDir))
		}
	}

	// 继承父进程的环境变量
	cmd.Env = os.Environ()

	// 设置子进程的输出
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr

	// 启动子进程
	if err := cmd.Start(); err != nil {
		if h.Logger != nil {
			h.Logger.Error(fmt.Sprintf("[BaseGrpcHooker] 启动子进程失败: %s", h.Name), err)
		}
		return fmt.Errorf("启动子进程失败: %w", err)
	}

	h.Process = cmd.Process

	if h.Logger != nil {
		h.Logger.Info(fmt.Sprintf("[BaseGrpcHooker] 子进程已启动: %s (PID: %d)", h.Name, cmd.Process.Pid))
	}

	// 等待子进程结束（非阻塞）
	go func() {
		if err := cmd.Wait(); err != nil {
			// 子进程退出
		}
		h.Mu.Lock()
		h.Process = nil
		h.Ready = false
		h.Mu.Unlock()
	}()

	return nil
}

// Restart 重启钩子（断开连接、重启子进程、重新连接）
func (h *BaseGrpcHooker) Restart() error {
	// 1. 断开连接
	h.Disconnect()

	// 2. Kill 现有进程
	h.Mu.Lock()
	if h.Process != nil {
		h.Process.Kill()
		h.Process = nil
	}
	h.Mu.Unlock()

	// 3. 重新启动
	return h.Start()
}

// Stop 停止钩子（断开连接、kill 子进程）
func (h *BaseGrpcHooker) Stop() {
	h.Mu.Lock()
	defer h.Mu.Unlock()

	// 断开 gRPC 连接
	if h.Conn != nil {
		h.Conn.Close()
		h.Conn = nil
		h.Client = nil
	}

	// Kill 子进程
	if h.Process != nil {
		if h.Logger != nil {
			h.Logger.Info(fmt.Sprintf("[BaseGrpcHooker] 正在停止钩子: %s (PID: %d)", h.Name, h.Process.Pid))
		}
		h.Process.Kill()
		h.Process = nil
	}

	h.Ready = false

	if h.Logger != nil {
		h.Logger.Info(fmt.Sprintf("[BaseGrpcHooker] 钩子已停止: %s", h.Name))
	}
}

// GetErrorMessage 获取错误信息
func (h *BaseGrpcHooker) GetErrorMessage() string {
	return fmt.Sprintf("%s_%s_%s 未连接", h.Id, h.HookType, h.Name)
}

// GetClient 获取 gRPC 客户端（线程安全）
// 返回值：
//   - client: gRPC 客户端
//   - ready: 是否已就绪
func (h *BaseGrpcHooker) GetClient() (hookproto.HookExecutorClient, bool) {
	h.Mu.RLock()
	defer h.Mu.RUnlock()
	if !h.Ready {
		return nil, false
	}
	return h.Client, true
}
