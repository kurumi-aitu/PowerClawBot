package wasm

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/pem"
	"fmt"
	"io"
	"net/http"
	"strings"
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

// HostHTTPPost 宿主 HTTP POST 函数，供 WASM 插件调用。
//
// 参数通过 WASM 内存传递：
//   - urlPtr, urlLen: 请求 URL
//   - bodyPtr, bodyLen: 请求体 JSON
//   - headerKeyPtr, headerKeyLen: 请求头 Key
//   - headerValPtr, headerValLen: 请求头 Value
//
// 返回值打包为 uint64：高 32 位为响应体指针，低 32 位为响应体长度。
func (h *hostFunctions) HostHTTPPost(ctx context.Context, m api.Module, params []uint64) uint64 {
	if len(params) != 6 {
		h.logger.Error("[WasmHost] host_http_post 参数数量错误")
		return 0
	}

	// 从 WASM 内存中读取参数
	url := readStringFromModule(m, uint32(params[0]), uint32(params[1]))
	body := readStringFromModule(m, uint32(params[2]), uint32(params[3]))
	headerKey := readStringFromModule(m, uint32(params[4]), uint32(params[5]))

	h.logger.Debug(fmt.Sprintf("[WasmHost] HTTP POST %s, Body: %s", url, body))

	// 创建 HTTP 请求
	req, err := http.NewRequestWithContext(ctx, "POST", url, strings.NewReader(body))
	if err != nil {
		h.logger.Error(fmt.Sprintf("[WasmHost] 创建请求失败: %v", err))
		return writeStringToModule(m, fmt.Sprintf(`{"success":false,"error":"创建请求失败: %s"}`, err.Error()))
	}

	// 设置请求头
	req.Header.Set("Content-Type", "application/json")
	if headerKey != "" {
		// headerVal 在这个函数中未使用，因为只需要一个 header key
	}

	// 发送请求
	resp, err := h.client.Do(req)
	if err != nil {
		h.logger.Error(fmt.Sprintf("[WasmHost] HTTP 请求失败: %v", err))
		return writeStringToModule(m, fmt.Sprintf(`{"success":false,"error":"HTTP 请求失败: %s"}`, err.Error()))
	}
	defer resp.Body.Close()

	// 读取响应
	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		h.logger.Error(fmt.Sprintf("[WasmHost] 读取响应失败: %v", err))
		return writeStringToModule(m, fmt.Sprintf(`{"success":false,"error":"读取响应失败: %s"}`, err.Error()))
	}

	h.logger.Debug(fmt.Sprintf("[WasmHost] 响应状态: %d, 响应体: %s", resp.StatusCode, string(respBody)))

	// 将响应体写入 WASM 内存并返回
	return writeStringToModule(m, string(respBody))
}

// HostSignRSA 宿主 RSA 签名函数，供 WASM 插件调用。
//
// 参数通过 WASM 内存传递：
//   - dataPtr, dataLen: 待签名的数据
//   - keyPtr, keyLen: PEM 格式的 RSA 私钥
//
// 返回值打包为 uint64：高 32 位为签名结果指针，低 32 位为签名结果长度。
func (h *hostFunctions) HostSignRSA(ctx context.Context, m api.Module, params []uint64) uint64 {
	if len(params) != 4 {
		h.logger.Error("[WasmHost] host_sign_rsa 参数数量错误")
		return 0
	}

	// 从 WASM 内存中读取参数
	data := readStringFromModule(m, uint32(params[0]), uint32(params[1]))
	privateKeyPEM := readStringFromModule(m, uint32(params[2]), uint32(params[3]))

	h.logger.Debug(fmt.Sprintf("[WasmHost] RSA 签名，数据长度: %d", len(data)))

	// 解析 PEM 格式的私钥
	block, _ := pem.Decode([]byte(privateKeyPEM))
	if block == nil {
		h.logger.Error("[WasmHost] 解析 PEM 失败")
		return writeStringToModule(m, "")
	}

	// 解析 PKCS8 格式的私钥
	privateKey, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		// 尝试 PKCS1 格式
		privateKey, err = x509.ParsePKCS1PrivateKey(block.Bytes)
		if err != nil {
			h.logger.Error(fmt.Sprintf("[WasmHost] 解析私钥失败: %v", err))
			return writeStringToModule(m, "")
		}
	}

	// 类型断言为 *rsa.PrivateKey
	rsaKey, ok := privateKey.(*rsa.PrivateKey)
	if !ok {
		h.logger.Error("[WasmHost] 私钥不是 RSA 类型")
		return writeStringToModule(m, "")
	}

	// 使用 SHA256 进行哈希
	hashed := sha256.Sum256([]byte(data))

	// 使用 RSA-SHA256 签名
	signature, err := rsa.SignPKCS1v15(rand.Reader, rsaKey, crypto.SHA256, hashed[:])
	if err != nil {
		h.logger.Error(fmt.Sprintf("[WasmHost] RSA 签名失败: %v", err))
		return writeStringToModule(m, "")
	}

	// Base64 编码签名结果
	signatureBase64 := base64.StdEncoding.EncodeToString(signature)

	h.logger.Debug(fmt.Sprintf("[WasmHost] RSA 签名成功，签名长度: %d", len(signatureBase64)))

	// 将签名结果写入 WASM 内存并返回
	return writeStringToModule(m, signatureBase64)
}

// HostGetTimestamp 宿主获取时间戳函数，供 WASM 插件调用。
// 返回当前时间的毫秒时间戳。
func (h *hostFunctions) HostGetTimestamp(ctx context.Context, m api.Module, params []uint64) uint64 {
	return uint64(time.Now().UnixMilli())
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
