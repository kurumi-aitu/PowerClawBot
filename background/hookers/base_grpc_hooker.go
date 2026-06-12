package hookers

import (
	"fmt"
	"os"
	"os/exec"
	"strings"
	"sync"

	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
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

	Process *os.Process                    `json:"-"`
	Conn    *grpc.ClientConn               `json:"-"`
	Client  hookproto.HookExecutorClient   `json:"-"`
	Mu      sync.RWMutex                   `json:"-"`
}

// NewBaseGrpcHooker 创建基类实例
func NewBaseGrpcHooker(reg *HookRegistration) BaseGrpcHooker {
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

// Start 启动钩子（启动子程序）
func (h *BaseGrpcHooker) Start() error {
	h.Mu.Lock()
	defer h.Mu.Unlock()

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

	// 创建命令
	cmd := exec.Command(cmdName, cmdArgs...)

	// 继承父进程的环境变量
	cmd.Env = os.Environ()

	// 设置子进程的输出
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr

	// 启动子进程
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("启动子进程失败: %w", err)
	}

	h.Process = cmd.Process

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

// Restart 重启钩子（重启子程序）
func (h *BaseGrpcHooker) Restart() error {
	// Kill 现有进程
	h.Mu.Lock()
	if h.Process != nil {
		h.Process.Kill()
		h.Process = nil
	}
	h.Ready = false
	h.Mu.Unlock()

	// 重新调用 Start()
	return h.Start()
}

// SetConn 设置连接对象
func (h *BaseGrpcHooker) SetConn(conn *grpc.ClientConn) {
	h.Mu.Lock()
	defer h.Mu.Unlock()
	h.Conn = conn
	h.Client = hookproto.NewHookExecutorClient(conn)
	h.Ready = true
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
