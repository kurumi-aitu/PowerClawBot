// tenant_login_plugin 是一个 WebAssembly 插件，用于获取租户登录信息。
// 通过调用外部租户平台的 /user/info 接口，返回用户信息。
package main

import (
	"encoding/binary"
	"encoding/json"
	"strings"
	"unsafe"
)

// 宿主提供的 HTTP GET 函数
//
//go:wasmimport env host_http_get
func host_http_get(urlPtr, urlLen, headerKeyPtr, headerKeyLen, headerValPtr, headerValLen uint32) uint64

// 宿主提供的日志函数
//
//go:wasmimport env host_log
func host_log(msgPtr, msgLen uint32)

// 全局变量保存输入和输出，防止被 GC 回收
var (
	inputBuffer  []byte
	outputBuffer []byte
)

// Config 请求配置
type Config struct {
	Token      string `json:"token"`
	BaseURL    string `json:"baseUrl"`
	EnvContent string `json:"envContent,omitempty"`
}

// UserInfo 用户信息响应
type UserInfo struct {
	ID       string `json:"id"`
	UserName string `json:"userName"`
	Avatar   string `json:"avatar"`
}

// ErrorResponse 错误响应
type ErrorResponse struct {
	Success bool   `json:"success"`
	Error   string `json:"error"`
}

// main 是 WASI 入口函数（必需）
func main() {}

// allocate 是导出函数，用于在 WASM 堆上分配内存。
// 宿主通过此函数分配缓冲区，然后写入数据。
//
//export allocate
func allocate(size uint32) uint32 {
	buf := make([]byte, size)
	return uint32(uintptr(unsafe.Pointer(&buf[0])))
}

// deallocate 是导出函数，用于释放 WASM 堆上的内存。
//
//export deallocate
func deallocate(ptr uint32, size uint32) {
	// Go 的 GC 会自动回收，这里不需要显式释放
}

// set_input 是导出函数，用于设置输入数据。
// 宿主将输入 JSON 写入由 allocate 分配的缓冲区，然后调用此函数。
//
//export set_input
func set_input(ptr uint32, length uint32) {
	inputBuffer = readMemory(ptr, length)
}

// parseEnvFile 解析 .env 文件内容，返回键值对映射。
// 支持的格式：
//   - KEY=VALUE
//   - KEY="VALUE"
//   - # 注释行（忽略）
//   - 空行（忽略）
func parseEnvFile(content string) map[string]string {
	envMap := make(map[string]string)
	lines := strings.Split(content, "\n")

	for _, line := range lines {
		line = strings.TrimSpace(line)

		// 跳过空行和注释
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}

		// 查找等号分隔符
		idx := strings.Index(line, "=")
		if idx <= 0 {
			continue
		}

		key := strings.TrimSpace(line[:idx])
		value := strings.TrimSpace(line[idx+1:])

		// 移除引号
		if len(value) >= 2 {
			if (value[0] == '"' && value[len(value)-1] == '"') ||
				(value[0] == '\'' && value[len(value)-1] == '\'') {
				value = value[1 : len(value)-1]
			}
		}

		envMap[key] = value
	}

	return envMap
}

// get_user_info 是导出函数，执行获取用户信息的逻辑。
// 返回值打包为 uint64：高 32 位为输出缓冲区指针，低 32 位为长度。
//
//export get_user_info
func get_user_info() uint64 {
	if len(inputBuffer) == 0 {
		return errorResult("输入为空，请先调用 set_input")
	}

	// 解析配置
	var config Config
	if err := json.Unmarshal(inputBuffer, &config); err != nil {
		return errorResult("解析配置失败: " + err.Error())
	}

	// 如果有 .env 内容，解析并补充配置
	if config.EnvContent != "" {
		envMap := parseEnvFile(config.EnvContent)
		logMessage("解析 .env 文件，获取到 " + formatID(int64(len(envMap))) + " 个配置项")

		// 从 .env 中补充 baseUrl（如果配置中未提供）
		if config.BaseURL == "" {
			if baseURL, ok := envMap["BASE_URL"]; ok {
				config.BaseURL = baseURL
				logMessage("从 .env 读取 BASE_URL: " + baseURL)
			} else if baseURL, ok := envMap["baseUrl"]; ok {
				config.BaseURL = baseURL
				logMessage("从 .env 读取 baseUrl: " + baseURL)
			}
		}
	}

	// 验证参数
	if config.Token == "" {
		return errorResult("token 不能为空")
	}
	if config.BaseURL == "" {
		return errorResult("baseUrl 不能为空")
	}

	logMessage("开始获取用户信息，baseUrl: " + config.BaseURL)

	// 构建请求 URL
	url := config.BaseURL + "/user/info"

	// 构建请求头
	headerKey := "Server-Token"
	headerVal := config.Token

	// 调用宿主 HTTP GET 函数
	respPtr := host_http_get(
		stringToPtr(url), uint32(len(url)),
		stringToPtr(headerKey), uint32(len(headerKey)),
		stringToPtr(headerVal), uint32(len(headerVal)),
	)

	// 解析响应
	respBodyPtr := uint32(respPtr >> 32)
	respBodyLen := uint32(respPtr & 0xFFFFFFFF)

	if respBodyLen == 0 {
		return errorResult("HTTP 请求失败，响应为空")
	}

	respBody := readMemory(respBodyPtr, respBodyLen)
	logMessage("收到响应长度: " + formatID(int64(respBodyLen)))

	// 解析外部平台的响应格式
	var externalResp struct {
		Success bool `json:"success"`
		Code    int  `json:"code"`
		Data    struct {
			ID       int64  `json:"id"`
			UserName string `json:"userName"`
			Avatar   string `json:"avatar"`
		} `json:"data"`
	}

	if err := json.Unmarshal(respBody, &externalResp); err != nil {
		return errorResult("解析响应失败: " + err.Error())
	}

	if !externalResp.Success {
		return errorResult("接口返回失败")
	}

	// 构建返回结果
	userInfo := UserInfo{
		ID:       formatID(externalResp.Data.ID),
		UserName: externalResp.Data.UserName,
		Avatar:   externalResp.Data.Avatar,
	}

	resultJSON, err := json.Marshal(userInfo)
	if err != nil {
		return errorResult("序列化结果失败: " + err.Error())
	}

	logMessage("获取用户信息成功: " + userInfo.UserName)

	// 保存结果并返回指针和长度
	outputBuffer = resultJSON
	return packPtrLen(uint32(uintptr(unsafe.Pointer(&outputBuffer[0]))), uint32(len(resultJSON)))
}

// get_output 是导出函数，用于获取输出数据的指针和长度。
// 返回值打包为 uint64：高 32 位为指针，低 32 位为长度。
//
//export get_output
func get_output() uint64 {
	if outputBuffer == nil {
		return 0
	}
	return packPtrLen(uint32(uintptr(unsafe.Pointer(&outputBuffer[0]))), uint32(len(outputBuffer)))
}

// errorResult 生成错误结果
func errorResult(msg string) uint64 {
	errResp := ErrorResponse{
		Success: false,
		Error:   msg,
	}
	errJSON, _ := json.Marshal(errResp)
	outputBuffer = errJSON
	logMessage("错误: " + msg)
	return packPtrLen(uint32(uintptr(unsafe.Pointer(&outputBuffer[0]))), uint32(len(errJSON)))
}

// readMemory 从 WASM 线性内存中读取数据
func readMemory(ptr, length uint32) []byte {
	if length == 0 {
		return nil
	}
	return unsafe.Slice((*byte)(unsafe.Pointer(uintptr(ptr))), length)
}

// stringToPtr 将字符串转换为 WASM 内存指针
func stringToPtr(s string) uint32 {
	if len(s) == 0 {
		return 0
	}
	return uint32(uintptr(unsafe.Pointer(unsafe.StringData(s))))
}

// packPtrLen 将指针和长度打包为 uint64
func packPtrLen(ptr, length uint32) uint64 {
	return uint64(ptr)<<32 | uint64(length)
}

// formatID 将 int64 ID 格式化为字符串
func formatID(id int64) string {
	if id == 0 {
		return "0"
	}
	buf := make([]byte, 0, 20)
	negative := false
	if id < 0 {
		negative = true
		id = -id
	}
	for id > 0 {
		buf = append(buf, byte('0'+id%10))
		id /= 10
	}
	if negative {
		buf = append(buf, '-')
	}
	for i, j := 0, len(buf)-1; i < j; i, j = i+1, j-1 {
		buf[i], buf[j] = buf[j], buf[i]
	}
	return string(buf)
}

// logMessage 向宿主发送日志
func logMessage(msg string) {
	host_log(stringToPtr(msg), uint32(len(msg)))
}

// 确保 binary 包被导入
var _ = binary.LittleEndian
