package hookers

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"

	hookproto "power-claw-bot/hookers/proto"

	"google.golang.org/grpc"
)

// MessageGrpcHooker 消息 gRPC 钩子实现
// 实现 IMessageHooker 接口，支持进程自管理
type MessageGrpcHooker struct {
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

// NewMessageGrpcHooker 创建消息 gRPC 钩子实例
func NewMessageGrpcHooker(reg *HookRegistration) *MessageGrpcHooker {
	hookPoints := make([]string, len(reg.HookPoints))
	for i, point := range reg.HookPoints {
		hookPoints[i] = string(point)
	}

	return &MessageGrpcHooker{
		Id:         reg.Id,
		HookType:   string(reg.HookType),
		Name:       reg.Name,
		Ready:      false,
		HookPoints: hookPoints,
		Command:    reg.Command,
	}
}

// GetId 获取钩子标识
func (h *MessageGrpcHooker) GetId() string {
	return h.Id
}

// GetHookType 获取钩子类型
func (h *MessageGrpcHooker) GetHookType() string {
	return h.HookType
}

// GetName 获取钩子名称
func (h *MessageGrpcHooker) GetName() string {
	return h.Name
}

// GetReady 获取钩子是否已准备就绪
func (h *MessageGrpcHooker) GetReady() bool {
	h.Mu.RLock()
	defer h.Mu.RUnlock()
	return h.Ready
}

// GetHookPoints 获取钩子作用点
func (h *MessageGrpcHooker) GetHookPoints() []string {
	return h.HookPoints
}

// Start 启动钩子（启动子程序）
func (h *MessageGrpcHooker) Start() error {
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
func (h *MessageGrpcHooker) Restart() error {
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
func (h *MessageGrpcHooker) SetConn(conn *grpc.ClientConn) {
	h.Mu.Lock()
	defer h.Mu.Unlock()
	h.Conn = conn
	h.Client = hookproto.NewHookExecutorClient(conn)
	h.Ready = true
}

// GetErrorMessage 获取错误信息
func (h *MessageGrpcHooker) GetErrorMessage() string {
	return fmt.Sprintf("%s_%s_%s 未连接", h.Id, h.HookType, h.Name)
}

// BeforeSessionMessage SessionMessage 运行前钩子
func (h *MessageGrpcHooker) BeforeSessionMessage(ctx *UserSessionContext) error {
	h.Mu.RLock()
	if !h.Ready {
		h.Mu.RUnlock()
		return fmt.Errorf(h.GetErrorMessage())
	}
	client := h.Client
	h.Mu.RUnlock()

	// 转换为 proto 类型
	protoCtx := &hookproto.UserSessionContext{
		SessionId:   ctx.SessionId,
		Title:       ctx.Title,
		Message:     ctx.Message,
		TokensUsage: ctx.TokensUsage,
		User: hookproto.User{
			Id:       ctx.User.Id,
			Username: ctx.User.Username,
			Role:     ctx.User.Role,
			TenantId: ctx.User.TenantId,
		},
	}

	// 通过连接调用客户端
	resp, err := client.ExecuteMessageHook(context.Background(), &hookproto.ExecuteMessageHookRequest{
		Method:         "BeforeSessionMessage",
		SessionContext: protoCtx,
	})
	if err != nil {
		return fmt.Errorf("gRPC 调用失败: %w", err)
	}

	if resp.Result != nil && resp.Result.Error != "" {
		return fmt.Errorf(resp.Result.Error)
	}

	return nil
}

// AfterSessionMessage SessionMessage 运行后钩子
func (h *MessageGrpcHooker) AfterSessionMessage(ctx *UserSessionContext) {
	h.Mu.RLock()
	if !h.Ready {
		h.Mu.RUnlock()
		return
	}
	client := h.Client
	h.Mu.RUnlock()

	// 转换为 proto 类型
	protoCtx := &hookproto.UserSessionContext{
		SessionId:   ctx.SessionId,
		Title:       ctx.Title,
		Message:     ctx.Message,
		TokensUsage: ctx.TokensUsage,
		User: hookproto.User{
			Id:       ctx.User.Id,
			Username: ctx.User.Username,
			Role:     ctx.User.Role,
			TenantId: ctx.User.TenantId,
		},
	}

	// 使用超时上下文，避免阻塞主流程
	timeoutCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// 通过连接调用客户端（fire-and-forget）
	_, _ = client.ExecuteMessageHook(timeoutCtx, &hookproto.ExecuteMessageHookRequest{
		Method:         "AfterSessionMessage",
		SessionContext: protoCtx,
	})
}

// BeforeTool 工具调用前钩子
func (h *MessageGrpcHooker) BeforeTool(toolCtx *HookToolCallContext) error {
	h.Mu.RLock()
	if !h.Ready {
		h.Mu.RUnlock()
		return fmt.Errorf(h.GetErrorMessage())
	}
	client := h.Client
	h.Mu.RUnlock()

	// 转换为 proto 类型
	protoToolCtx := &hookproto.HookToolCallContext{
		ToolName:  toolCtx.ToolName,
		Args:      toolCtx.Args,
		Result:    toolCtx.Result,
		SessionId: toolCtx.SessionId,
		Title:     toolCtx.Title,
	}

	// 通过连接调用客户端
	resp, err := client.ExecuteMessageHook(context.Background(), &hookproto.ExecuteMessageHookRequest{
		Method:      "BeforeTool",
		ToolContext: protoToolCtx,
	})
	if err != nil {
		return fmt.Errorf("gRPC 调用失败: %w", err)
	}

	if resp.Result != nil && resp.Result.Error != "" {
		return fmt.Errorf(resp.Result.Error)
	}

	return nil
}

// AfterTool 工具调用后钩子
func (h *MessageGrpcHooker) AfterTool(toolCtx *HookToolCallContext, result string) {
	h.Mu.RLock()
	if !h.Ready {
		h.Mu.RUnlock()
		return
	}
	client := h.Client
	h.Mu.RUnlock()

	// 转换为 proto 类型
	protoToolCtx := &hookproto.HookToolCallContext{
		ToolName:  toolCtx.ToolName,
		Args:      toolCtx.Args,
		Result:    result,
		SessionId: toolCtx.SessionId,
		Title:     toolCtx.Title,
	}

	// 使用超时上下文，避免阻塞主流程
	timeoutCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// 通过连接调用客户端（fire-and-forget）
	_, _ = client.ExecuteMessageHook(timeoutCtx, &hookproto.ExecuteMessageHookRequest{
		Method:      "AfterTool",
		ToolContext: protoToolCtx,
	})
}
