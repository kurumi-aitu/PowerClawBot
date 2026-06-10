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

// 宿主提供的 HTTP POST 函数
//
//go:wasmimport env host_http_post
func host_http_post(urlPtr, urlLen, bodyPtr, bodyLen, headerKeyPtr, headerKeyLen uint32) uint64

// 宿主提供的日志函数
//
//go:wasmimport env host_log
func host_log(msgPtr, msgLen uint32)

// 宿主提供的 RSA 签名函数
//
//go:wasmimport env host_sign_rsa
func host_sign_rsa(dataPtr, dataLen, keyPtr, keyLen uint32) uint64

// 宿主提供的获取时间戳函数（毫秒）
//
//go:wasmimport env host_get_timestamp
func host_get_timestamp() uint64

// 全局变量保存输入和输出，防止被 GC 回收
var (
	inputBuffer  []byte
	outputBuffer []byte
	envConfig    map[string]string // 缓存的环境配置
)

// Config 请求配置
type Config struct {
	Token      string `json:"token"`
	BaseURL    string `json:"baseUrl"`
	EnvContent string `json:"envContent,omitempty"`
}

// BalanceRequest 余额查询请求
type BalanceRequest struct {
	TenantID string `json:"tenantId"`
}

// ConsumeRequest 用量消耗请求
type ConsumeRequest struct {
	TenantID    string `json:"tenantId"`
	ComponentID string `json:"componentId"`
	Timestamp   int64  `json:"timestamp"`
	SK          string `json:"sk"`
}

// BalanceResponse 余额响应
type BalanceResponse struct {
	Success bool   `json:"success"`
	Data    *Balance `json:"data,omitempty"`
	Error   string `json:"error,omitempty"`
}

// Balance 余额数据
type Balance struct {
	TenantID string  `json:"tenantId"`
	Amount   float64 `json:"amount"`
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

// getEnvConfig 获取环境配置，如果未初始化则解析 .env 内容
func getEnvConfig() map[string]string {
	if envConfig == nil {
		// 从输入中获取 .env 内容
		if len(inputBuffer) > 0 {
			var config Config
			if err := json.Unmarshal(inputBuffer, &config); err == nil && config.EnvContent != "" {
				envConfig = parseEnvFile(config.EnvContent)
			}
		}
		if envConfig == nil {
			envConfig = make(map[string]string)
		}
	}
	return envConfig
}

// signWithRSA 使用宿主 RSA 签名函数对数据进行签名
func signWithRSA(data string, privateKey string) string {
	result := host_sign_rsa(
		stringToPtr(data), uint32(len(data)),
		stringToPtr(privateKey), uint32(len(privateKey)),
	)
	resultPtr := uint32(result >> 32)
	resultLen := uint32(result & 0xFFFFFFFF)
	if resultLen == 0 {
		return ""
	}
	return string(readMemory(resultPtr, resultLen))
}

// get_balance 是导出函数，获取租户余额。
// 输入 JSON 格式：{"tenantId": "xxx"}
// 返回值打包为 uint64：高 32 位为输出缓冲区指针，低 32 位为长度。
//
//export get_balance
func get_balance() uint64 {
	if len(inputBuffer) == 0 {
		return errorResult("输入为空，请先调用 set_input")
	}

	// 解析配置获取 baseUrl
	var config Config
	if err := json.Unmarshal(inputBuffer, &config); err != nil {
		return errorResult("解析配置失败: " + err.Error())
	}

	// 从 .env 中补充配置
	env := getEnvConfig()
	if config.BaseURL == "" {
		if baseURL, ok := env["BASE_URL"]; ok {
			config.BaseURL = baseURL
		}
	}

	if config.BaseURL == "" {
		return errorResult("baseUrl 不能为空")
	}

	// 解析请求参数
	var req BalanceRequest
	if err := json.Unmarshal(inputBuffer, &req); err != nil {
		return errorResult("解析请求参数失败: " + err.Error())
	}

	if req.TenantID == "" {
		return errorResult("tenantId 不能为空")
	}

	logMessage("开始获取租户余额，tenantId: " + req.TenantID)

	// 构建请求 URL
	url := config.BaseURL + "/tenant/balance"

	// 构建请求体
	reqBody, _ := json.Marshal(req)

	// 调用宿主 HTTP POST 函数
	respPtr := host_http_post(
		stringToPtr(url), uint32(len(url)),
		stringToPtr(string(reqBody)), uint32(len(reqBody)),
		stringToPtr(""), 0,
	)

	// 解析响应
	respBodyPtr := uint32(respPtr >> 32)
	respBodyLen := uint32(respPtr & 0xFFFFFFFF)

	if respBodyLen == 0 {
		return errorResult("HTTP 请求失败，响应为空")
	}

	respBody := readMemory(respBodyPtr, respBodyLen)
	logMessage("收到响应长度: " + formatID(int64(respBodyLen)))

	// 直接返回响应
	outputBuffer = respBody
	return packPtrLen(uint32(uintptr(unsafe.Pointer(&outputBuffer[0]))), uint32(len(respBody)))
}

// consume_usage 是导出函数，提交租户用量消耗。
// 输入 JSON 格式：{"tenantId": "xxx", "amount": 100}
// 需要从 .env 中读取 PRIVATE_KEY 和 COMPONENT_ID
// 返回值打包为 uint64：高 32 位为输出缓冲区指针，低 32 位为长度。
//
//export consume_usage
func consume_usage() uint64 {
	if len(inputBuffer) == 0 {
		return errorResult("输入为空，请先调用 set_input")
	}

	// 解析配置获取 baseUrl
	var config Config
	if err := json.Unmarshal(inputBuffer, &config); err != nil {
		return errorResult("解析配置失败: " + err.Error())
	}

	// 从 .env 中补充配置
	env := getEnvConfig()
	if config.BaseURL == "" {
		if baseURL, ok := env["BASE_URL"]; ok {
			config.BaseURL = baseURL
		}
	}

	if config.BaseURL == "" {
		return errorResult("baseUrl 不能为空")
	}

	// 获取私钥和组件ID
	privateKey, _ := env["PRIVATE_KEY"]
	componentID, _ := env["COMPONENT_ID"]

	if privateKey == "" {
		return errorResult("PRIVATE_KEY 未配置，请在 .env 文件中设置")
	}
	if componentID == "" {
		return errorResult("COMPONENT_ID 未配置，请在 .env 文件中设置")
	}

	// 解析请求参数
	var req struct {
		TenantID string `json:"tenantId"`
		Amount   int64  `json:"amount"`
	}
	if err := json.Unmarshal(inputBuffer, &req); err != nil {
		return errorResult("解析请求参数失败: " + err.Error())
	}

	if req.TenantID == "" {
		return errorResult("tenantId 不能为空")
	}

	logMessage("开始提交用量消耗，tenantId: " + req.TenantID)

	// 获取当前时间戳（毫秒）
	timestamp := timeNowUnixMilli()

	// 使用 RSA 私钥对时间戳进行签名
	timestampStr := formatID(timestamp)
	signature := signWithRSA(timestampStr, privateKey)

	if signature == "" {
		return errorResult("RSA 签名失败")
	}

	logMessage("RSA 签名成功")

	// 构建请求体
	consumeReq := ConsumeRequest{
		TenantID:    req.TenantID,
		ComponentID: componentID,
		Timestamp:   timestamp,
		SK:          signature,
	}

	reqBody, _ := json.Marshal(consumeReq)

	// 构建请求 URL
	url := config.BaseURL + "/tenant/consume"

	// 调用宿主 HTTP POST 函数
	respPtr := host_http_post(
		stringToPtr(url), uint32(len(url)),
		stringToPtr(string(reqBody)), uint32(len(reqBody)),
		stringToPtr(""), 0,
	)

	// 解析响应
	respBodyPtr := uint32(respPtr >> 32)
	respBodyLen := uint32(respPtr & 0xFFFFFFFF)

	if respBodyLen == 0 {
		return errorResult("HTTP 请求失败，响应为空")
	}

	respBody := readMemory(respBodyPtr, respBodyLen)
	logMessage("收到响应长度: " + formatID(int64(respBodyLen)))

	// 直接返回响应
	outputBuffer = respBody
	return packPtrLen(uint32(uintptr(unsafe.Pointer(&outputBuffer[0]))), uint32(len(respBody)))
}

// timeNowUnixMilli 获取当前时间戳（毫秒）
// 通过宿主函数获取，因为 WASM 环境中无法直接获取系统时间
func timeNowUnixMilli() int64 {
	return int64(host_get_timestamp())
}

// 确保 binary 包被导入
var _ = binary.LittleEndian
