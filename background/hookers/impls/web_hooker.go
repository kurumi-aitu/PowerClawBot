package impls

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"power-claw-bot/hookers"

	"google.golang.org/grpc"
)

// WebHooker Webhook 钩子实现
// 通过 HTTP POST 调用远程 Webhook 接口
type WebHooker struct {
	reg    *hookers.HookRegistration
	client *http.Client
	url    string
}

// NewWebHooker 创建 Webhook 钩子实例
func NewWebHooker(reg *hookers.HookRegistration) (*WebHooker, error) {
	webhookUrl, _ := reg.Extra["webhookUrl"].(string)
	if webhookUrl == "" {
		return nil, fmt.Errorf("webhookUrl 未配置")
	}

	// 获取超时配置，默认 10 秒
	timeoutSeconds := 10
	if v, ok := reg.Extra["timeoutSeconds"].(int); ok && v > 0 {
		timeoutSeconds = v
	} else if v, ok := reg.Extra["timeoutSeconds"].(float64); ok && v > 0 {
		timeoutSeconds = int(v)
	}

	return &WebHooker{
		reg: reg,
		client: &http.Client{
			Timeout: time.Duration(timeoutSeconds) * time.Second,
		},
		url: webhookUrl,
	}, nil
}

// GetId 获取钩子标识
func (w *WebHooker) GetId() string {
	return w.reg.Id
}

// GetHookType 获取钩子类型
func (w *WebHooker) GetHookType() string {
	return string(w.reg.HookType)
}

// GetName 获取钩子名称
func (w *WebHooker) GetName() string {
	return w.reg.Name
}

// GetReady 获取钩子是否已准备就绪
func (w *WebHooker) GetReady() bool {
	return true
}

// GetHookPoints 获取钩子作用点
func (w *WebHooker) GetHookPoints() []string {
	points := make([]string, len(w.reg.HookPoints))
	for i, p := range w.reg.HookPoints {
		points[i] = string(p)
	}
	return points
}

// Start 启动钩子
func (w *WebHooker) Start() error {
	return nil
}

// Restart 重启钩子
func (w *WebHooker) Restart() error {
	return nil
}

// SetConn 设置连接对象
func (w *WebHooker) SetConn(conn *grpc.ClientConn) {
}

// BeforeSessionMessage SessionMessage 运行前钩子
// 向 Webhook 发送 POST 请求，根据响应决定是否拦截
func (w *WebHooker) BeforeSessionMessage(ctx *hookers.UserSessionContext) error {
	return w.executeHook(hookers.HookTriggerBeforeSessionMessage, ctx)
}

// AfterSessionMessage SessionMessage 运行后钩子
// fire-and-forget，忽略错误
func (w *WebHooker) AfterSessionMessage(ctx *hookers.UserSessionContext) {
	_ = w.executeHook(hookers.HookTriggerAfterSessionMessage, ctx)
}

// BeforeTool 工具调用前钩子
// 向 Webhook 发送 POST 请求，根据响应决定是否拦截
func (w *WebHooker) BeforeTool(toolCtx *hookers.HookToolCallContext) error {
	return w.executeHook(hookers.HookTriggerBeforeTool, toolCtx)
}

// AfterTool 工具调用后钩子
// fire-and-forget，忽略错误
func (w *WebHooker) AfterTool(toolCtx *hookers.HookToolCallContext, result string) {
	toolCtx.Result = result
	_ = w.executeHook(hookers.HookTriggerAfterTool, toolCtx)
}

// executeHook 执行 Webhook 调用
// 直接序列化 context 作为请求体，触发类型通过 header 传递
func (w *WebHooker) executeHook(triggerType hookers.HookTriggerType, data interface{}) error {
	// 序列化请求体（直接序列化 context）
	jsonData, err := json.Marshal(data)
	if err != nil {
		return fmt.Errorf("序列化请求失败: %w", err)
	}

	// 创建请求
	httpCtx, cancel := context.WithTimeout(context.Background(), w.client.Timeout)
	defer cancel()

	req, err := http.NewRequestWithContext(httpCtx, "POST", w.url, bytes.NewBuffer(jsonData))
	if err != nil {
		return fmt.Errorf("创建请求失败: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Hook-Trigger", string(triggerType))

	// 如果配置了 secret，添加签名头
	if secret, ok := w.reg.Extra["secret"].(string); ok && secret != "" {
		req.Header.Set("X-Hook-Secret", secret)
	}

	// 发送请求
	resp, err := w.client.Do(req)
	if err != nil {
		return fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()

	// 读取响应
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return fmt.Errorf("读取响应失败: %w", err)
	}

	// 检查状态码
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("Webhook 返回状态码 %d: %s", resp.StatusCode, string(body))
	}

	// 解析响应
	var hookResp hookers.HookResponse
	if err := json.Unmarshal(body, &hookResp); err != nil {
		// 解析失败视为允许通过
		return nil
	}

	// 如果响应包含错误信息，返回错误
	if hookResp.Error != "" {
		return fmt.Errorf("%s", hookResp.Error)
	}

	return nil
}
