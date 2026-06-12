package hookers

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"

	"power-claw-bot/common/interfaces"
	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

// TenantGrpcHooker 租户 gRPC 钩子实现
// 实现 ITenantHooker 接口，支持进程自管理
type TenantGrpcHooker struct {
	Id         string   `json:"id"`
	HookType   string   `json:"hookType"`
	Name       string   `json:"name"`
	Ready      bool     `json:"ready"`
	HookPoints []string `json:"hookPoints"`
	Command    string   `json:"command"`

	Process *os.Process           `json:"-"`
	Conn    *grpc.ClientConn      `json:"-"`
	Client  hookproto.HookExecutorClient `json:"-"`
	Mu      sync.RWMutex          `json:"-"`
}

// NewTenantGrpcHooker 创建租户 gRPC 钩子实例
func NewTenantGrpcHooker(reg *HookRegistration) *TenantGrpcHooker {
	hookPoints := make([]string, len(reg.HookPoints))
	for i, point := range reg.HookPoints {
		hookPoints[i] = string(point)
	}

	return &TenantGrpcHooker{
		Id:         reg.Id,
		HookType:   string(reg.HookType),
		Name:       reg.Name,
		Ready:      false,
		HookPoints: hookPoints,
		Command:    reg.Command,
	}
}

// GetId 获取钩子标识
func (h *TenantGrpcHooker) GetId() string {
	return h.Id
}

// GetHookType 获取钩子类型
func (h *TenantGrpcHooker) GetHookType() string {
	return h.HookType
}

// GetName 获取钩子名称
func (h *TenantGrpcHooker) GetName() string {
	return h.Name
}

// GetReady 获取钩子是否已准备就绪
func (h *TenantGrpcHooker) GetReady() bool {
	h.Mu.RLock()
	defer h.Mu.RUnlock()
	return h.Ready
}

// GetHookPoints 获取钩子作用点
func (h *TenantGrpcHooker) GetHookPoints() []string {
	return h.HookPoints
}

// Start 启动钩子（启动子程序）
func (h *TenantGrpcHooker) Start() error {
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
func (h *TenantGrpcHooker) Restart() error {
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
func (h *TenantGrpcHooker) SetConn(conn *grpc.ClientConn) {
	h.Mu.Lock()
	defer h.Mu.Unlock()
	h.Conn = conn
	h.Client = hookproto.NewHookExecutorClient(conn)
	h.Ready = true
}

// GetErrorMessage 获取错误信息
func (h *TenantGrpcHooker) GetErrorMessage() string {
	return fmt.Sprintf("%s_%s_%s 未连接", h.Id, h.HookType, h.Name)
}

// Authenticate 通过 token 去租户系统进行认证，返回用户信息
func (h *TenantGrpcHooker) Authenticate(token string, userInfo interfaces.IUser) (interfaces.IUser, error) {
	h.Mu.RLock()
	if !h.Ready {
		h.Mu.RUnlock()
		return interfaces.IUser{}, fmt.Errorf(h.GetErrorMessage())
	}
	client := h.Client
	h.Mu.RUnlock()

	// 构建请求
	req := &hookproto.AuthenticateRequest{
		Token: token,
	}

	// 如果有现有用户信息，传递给钩子
	if userInfo.Id != "" {
		req.User = &hookproto.User{
			Id:       userInfo.Id,
			Username: userInfo.Username,
			Role:     userInfo.Role,
			TenantId: userInfo.TenantId,
		}
	}

	// 使用超时上下文
	timeoutCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// 通过连接调用客户端
	resp, err := client.ExecuteTenantHook(timeoutCtx, &hookproto.ExecuteTenantHookRequest{
		Method:      "Authenticate",
		AuthRequest: req,
	})
	if err != nil {
		return interfaces.IUser{}, fmt.Errorf("gRPC 调用失败: %w", err)
	}

	if resp.Result == nil || !resp.Result.Success {
		errorMsg := "认证失败"
		if resp.Result != nil && resp.Result.Error != "" {
			errorMsg = resp.Result.Error
		}
		return interfaces.IUser{}, fmt.Errorf(errorMsg)
	}

	if resp.Result.User == nil {
		return interfaces.IUser{}, fmt.Errorf("认证响应中用户信息为空")
	}

	// 转换为 IUser
	user := interfaces.IUser{
		Id:        resp.Result.User.Id,
		Username:  resp.Result.User.Username,
		Role:      resp.Result.User.Role,
		IsEnabled: resp.Result.User.IsEnabled,
		TenantId:  resp.Result.User.TenantId,
	}

	return user, nil
}
