package wasm

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/tetratelabs/wazero/api"
)

// hostFunctions 宿主函数集合，提供给 WASM 插件调用
type hostFunctions struct {
	logger ILogger
	client *http.Client
}

// ILogger 日志接口（与 interfaces.ILogger 签名一致）
type ILogger interface {
	Info(format string, values ...any)
	Error(format string, values ...any)
	Debug(format string, values ...any)
	Warn(format string, values ...any)
}

// newHostFunctions 创建宿主函数实例
func newHostFunctions(logger ILogger) *hostFunctions {
	return &hostFunctions{
		logger: logger,
		client: &http.Client{
			Timeout: 30 * time.Second,
		},
	}
}

// HostHTTPGet 宿主 HTTP GET 函数，供 WASM 插件调用。
//
// 参数通过 WASM 内存传递：
//   - urlPtr, urlLen: 请求 URL
//   - headerKeyPtr, headerKeyLen: 请求头 Key
//   - headerValPtr, headerValLen: 请求头 Value
//
// 返回值打包为 uint64：高 32 位为响应体指针，低 32 位为响应体长度。
func (h *hostFunctions) HostHTTPGet(ctx context.Context, m api.Module, params []uint64) uint64 {
	if len(params) != 6 {
		h.logger.Error("[WasmHost] host_http_get 参数数量错误")
		return 0
	}

	// 从 WASM 内存中读取参数
	url := readStringFromModule(m, uint32(params[0]), uint32(params[1]))
	headerKey := readStringFromModule(m, uint32(params[2]), uint32(params[3]))
	headerVal := readStringFromModule(m, uint32(params[4]), uint32(params[5]))

	h.logger.Debug(fmt.Sprintf("[WasmHost] HTTP GET %s, Header: %s=%s", url, headerKey, headerVal))

	// 创建 HTTP 请求
	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		h.logger.Error(fmt.Sprintf("[WasmHost] 创建请求失败: %v", err))
		return writeStringToModule(m, fmt.Sprintf(`{"success":false,"error":"创建请求失败: %s"}`, err.Error()))
	}

	// 设置请求头
	req.Header.Set(headerKey, headerVal)

	// 发送请求
	resp, err := h.client.Do(req)
	if err != nil {
		h.logger.Error(fmt.Sprintf("[WasmHost] HTTP 请求失败: %v", err))
		return writeStringToModule(m, fmt.Sprintf(`{"success":false,"error":"HTTP 请求失败: %s"}`, err.Error()))
	}
	defer resp.Body.Close()

	// 读取响应
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		h.logger.Error(fmt.Sprintf("[WasmHost] 读取响应失败: %v", err))
		return writeStringToModule(m, fmt.Sprintf(`{"success":false,"error":"读取响应失败: %s"}`, err.Error()))
	}

	h.logger.Debug(fmt.Sprintf("[WasmHost] 响应状态: %d, 响应体: %s", resp.StatusCode, string(body)))

	// 将响应体写入 WASM 内存并返回
	return writeStringToModule(m, string(body))
}

// HostLog 宿主日志函数，供 WASM 插件调用。
func (h *hostFunctions) HostLog(ctx context.Context, m api.Module, params []uint64) {
	if len(params) != 2 {
		return
	}
	msg := readStringFromModule(m, uint32(params[0]), uint32(params[1]))
	h.logger.Info(fmt.Sprintf("[WasmPlugin] %s", msg))
}

// readStringFromModule 从 WASM 模块内存中读取字符串
func readStringFromModule(m api.Module, ptr, length uint32) string {
	if length == 0 {
		return ""
	}
	bytes, ok := m.Memory().Read(ptr, length)
	if !ok {
		return ""
	}
	return string(bytes)
}

// writeStringToModule 将字符串写入 WASM 模块内存，返回打包的指针和长度。
// 使用插件导出的 allocate 函数分配内存，确保不破坏 WASM 模块的堆结构。
func writeStringToModule(m api.Module, s string) uint64 {
	bytes := []byte(s)
	length := uint32(len(bytes))

	if length == 0 {
		return 0
	}

	// 调用插件导出的 allocate 函数分配内存
	allocateFunc := m.ExportedFunction("allocate")
	if allocateFunc == nil {
		// 如果没有 allocate 函数，使用备用方案：写入内存末尾区域
		// 获取内存大小，写入到末尾的安全区域
		memSize := m.Memory().Size()
		// 预留一些空间，写入到内存末尾
		offset := memSize - length - 1024
		if offset >= memSize {
			return 0
		}
		ok := m.Memory().Write(offset, bytes)
		if !ok {
			return 0
		}
		return uint64(offset)<<32 | uint64(length)
	}

	// 使用 allocate 分配内存
	results, err := allocateFunc.Call(context.Background(), uint64(length))
	if err != nil {
		return 0
	}
	ptr := uint32(results[0])

	// 写入数据
	ok := m.Memory().Write(ptr, bytes)
	if !ok {
		return 0
	}

	// 打包返回值：高 32 位为指针，低 32 位为长度
	return uint64(ptr)<<32 | uint64(length)
}
