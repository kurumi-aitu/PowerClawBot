package wasm

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/tetratelabs/wazero"
	"github.com/tetratelabs/wazero/api"
	"github.com/tetratelabs/wazero/imports/wasi_snapshot_preview1"
)

// WasmRuntime WASM 运行时管理器
type WasmRuntime struct {
	logger   ILogger
	runtime  wazero.Runtime
	plugins  map[string]*loadedPlugin
	mu       sync.RWMutex
	ctx      context.Context
}

// loadedPlugin 已加载的插件信息
type loadedPlugin struct {
	config PluginConfig
	module api.Module
}

// NewRuntime 创建 WASM 运行时实例
func NewRuntime(logger ILogger) *WasmRuntime {
	ctx := context.Background()

	// 创建 wazero 运行时
	runtime := wazero.NewRuntime(ctx)

	// 初始化 WASI
	wasi_snapshot_preview1.Instantiate(ctx, runtime)

	return &WasmRuntime{
		logger:  logger,
		runtime: runtime,
		plugins: make(map[string]*loadedPlugin),
		ctx:     ctx,
	}
}

// LoadPlugin 加载 WASM 插件
func (r *WasmRuntime) LoadPlugin(config PluginConfig) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	// 检查插件是否已加载
	if _, exists := r.plugins[config.Name]; exists {
		return fmt.Errorf("插件 %s 已加载", config.Name)
	}

	// 读取插件目录下的 .env 文件
	envContent := r.loadEnvFile(config.Path)

	// 将 .env 内存保存到配置中
	config.EnvContent = envContent

	// 读取 WASM 文件
	wasmBytes, err := os.ReadFile(config.Path)
	if err != nil {
		return fmt.Errorf("读取 WASM 文件失败: %w", err)
	}

	// 编译 WASM 模块
	compiled, err := r.runtime.CompileModule(r.ctx, wasmBytes)
	if err != nil {
		return fmt.Errorf("编译 WASM 模块失败: %w", err)
	}

	// 创建宿主函数
	hostFuncs := newHostFunctions(r.logger)

	// 实例化模块，注入宿主函数
	moduleConfig := wazero.NewModuleConfig().
		WithStdin(os.Stdin).
		WithStdout(os.Stdout).
		WithStderr(os.Stderr)

	// 注册宿主函数
	envBuilder := r.runtime.NewHostModuleBuilder("env")
	envBuilder.NewFunctionBuilder().
		WithGoModuleFunction(
			api.GoModuleFunc(func(ctx context.Context, m api.Module, stack []uint64) {
				result := hostFuncs.HostHTTPGet(ctx, m, stack)
				stack[0] = result
			}),
			[]api.ValueType{api.ValueTypeI32, api.ValueTypeI32, api.ValueTypeI32, api.ValueTypeI32, api.ValueTypeI32, api.ValueTypeI32},
			[]api.ValueType{api.ValueTypeI64},
		).
		WithName("host_http_get").
		Export("host_http_get")

	envBuilder.NewFunctionBuilder().
		WithGoModuleFunction(
			api.GoModuleFunc(func(ctx context.Context, m api.Module, stack []uint64) {
				hostFuncs.HostLog(ctx, m, stack)
			}),
			[]api.ValueType{api.ValueTypeI32, api.ValueTypeI32},
			nil,
		).
		WithName("host_log").
		Export("host_log")

	envBuilder.NewFunctionBuilder().
		WithGoModuleFunction(
			api.GoModuleFunc(func(ctx context.Context, m api.Module, stack []uint64) {
				result := hostFuncs.HostHTTPPost(ctx, m, stack)
				stack[0] = result
			}),
			[]api.ValueType{api.ValueTypeI32, api.ValueTypeI32, api.ValueTypeI32, api.ValueTypeI32, api.ValueTypeI32, api.ValueTypeI32},
			[]api.ValueType{api.ValueTypeI64},
		).
		WithName("host_http_post").
		Export("host_http_post")

	envBuilder.NewFunctionBuilder().
		WithGoModuleFunction(
			api.GoModuleFunc(func(ctx context.Context, m api.Module, stack []uint64) {
				result := hostFuncs.HostSignRSA(ctx, m, stack)
				stack[0] = result
			}),
			[]api.ValueType{api.ValueTypeI32, api.ValueTypeI32, api.ValueTypeI32, api.ValueTypeI32},
			[]api.ValueType{api.ValueTypeI64},
		).
		WithName("host_sign_rsa").
		Export("host_sign_rsa")

	envBuilder.NewFunctionBuilder().
		WithGoModuleFunction(
			api.GoModuleFunc(func(ctx context.Context, m api.Module, stack []uint64) {
				stack[0] = hostFuncs.HostGetTimestamp(ctx, m, stack)
			}),
			nil,
			[]api.ValueType{api.ValueTypeI64},
		).
		WithName("host_get_timestamp").
		Export("host_get_timestamp")

	// 实例化宿主模块
	_, err = envBuilder.Instantiate(r.ctx)
	if err != nil {
		return fmt.Errorf("实例化宿主模块失败: %w", err)
	}

	// 实例化插件模块
	module, err := r.runtime.InstantiateModule(r.ctx, compiled, moduleConfig)
	if err != nil {
		return fmt.Errorf("实例化插件模块失败: %w", err)
	}

	// 保存插件
	r.plugins[config.Name] = &loadedPlugin{
		config: config,
		module: module,
	}

	r.logger.Info(fmt.Sprintf("[WasmRuntime] 插件 %s 加载成功: %s", config.Name, config.Path))
	return nil
}

// GetUserInfo 调用插件获取用户信息
func (r *WasmRuntime) GetUserInfo(pluginName string, token string) (*UserInfo, error) {
	r.mu.RLock()
	plugin, exists := r.plugins[pluginName]
	r.mu.RUnlock()

	if !exists {
		return nil, fmt.Errorf("插件 %s 未加载", pluginName)
	}

	// 构建输入 JSON
	input := Config{
		Token:      token,
		BaseURL:    plugin.config.BaseURL,
		EnvContent: plugin.config.EnvContent,
	}
	inputJSON, err := json.Marshal(input)
	if err != nil {
		return nil, fmt.Errorf("序列化输入失败: %w", err)
	}

	// 获取插件导出的函数
	allocateFunc := plugin.module.ExportedFunction("allocate")
	deallocateFunc := plugin.module.ExportedFunction("deallocate")
	setInputFunc := plugin.module.ExportedFunction("set_input")
	getUserInfoFunc := plugin.module.ExportedFunction("get_user_info")

	if allocateFunc == nil || setInputFunc == nil || getUserInfoFunc == nil {
		return nil, fmt.Errorf("插件缺少必要的导出函数")
	}

	// 分配内存用于存储输入
	inputLen := uint64(len(inputJSON))
	results, err := allocateFunc.Call(r.ctx, inputLen)
	if err != nil {
		return nil, fmt.Errorf("分配内存失败: %w", err)
	}
	inputPtr := uint32(results[0])

	// 将输入数据写入 WASM 内存
	ok := plugin.module.Memory().Write(inputPtr, inputJSON)
	if !ok {
		return nil, fmt.Errorf("写入输入数据失败")
	}

	// 调用 set_input 设置输入
	_, err = setInputFunc.Call(r.ctx, uint64(inputPtr), inputLen)
	if err != nil {
		return nil, fmt.Errorf("设置输入失败: %w", err)
	}

	// 调用 get_user_info 执行逻辑
	results, err = getUserInfoFunc.Call(r.ctx)
	if err != nil {
		return nil, fmt.Errorf("调用 get_user_info 失败: %w", err)
	}

	// 解析返回值：高 32 位为指针，低 32 位为长度
	packed := results[0]
	outputPtr := uint32(packed >> 32)
	outputLen := uint32(packed & 0xFFFFFFFF)

	if outputLen == 0 {
		return nil, fmt.Errorf("插件返回空结果")
	}

	// 读取输出数据
	outputBytes, ok := plugin.module.Memory().Read(outputPtr, outputLen)
	if !ok {
		return nil, fmt.Errorf("读取输出数据失败")
	}

	// 检查是否为错误响应
	var errResp PluginError
	if err := json.Unmarshal(outputBytes, &errResp); err == nil && !errResp.Success {
		return nil, fmt.Errorf("插件错误: %s", errResp.Error)
	}

	// 解析用户信息
	var userInfo UserInfo
	if err := json.Unmarshal(outputBytes, &userInfo); err != nil {
		return nil, fmt.Errorf("解析用户信息失败: %w", err)
	}

	// 释放分配的内存
	if deallocateFunc != nil {
		deallocateFunc.Call(r.ctx, uint64(inputPtr), inputLen)
	}

	return &userInfo, nil
}

// GetBalance 获取租户余额
func (r *WasmRuntime) GetBalance(pluginName string, tenantID string) (*BalanceResponse, error) {
	r.mu.RLock()
	plugin, exists := r.plugins[pluginName]
	r.mu.RUnlock()

	if !exists {
		return nil, fmt.Errorf("插件 %s 未加载", pluginName)
	}

	// 构建输入 JSON
	input := map[string]string{
		"tenantId":   tenantID,
		"envContent": plugin.config.EnvContent,
	}
	inputJSON, err := json.Marshal(input)
	if err != nil {
		return nil, fmt.Errorf("序列化输入失败: %w", err)
	}

	// 获取插件导出的函数
	allocateFunc := plugin.module.ExportedFunction("allocate")
	deallocateFunc := plugin.module.ExportedFunction("deallocate")
	setInputFunc := plugin.module.ExportedFunction("set_input")
	getBalanceFunc := plugin.module.ExportedFunction("get_balance")

	if allocateFunc == nil || setInputFunc == nil || getBalanceFunc == nil {
		return nil, fmt.Errorf("插件缺少必要的导出函数")
	}

	// 分配内存用于存储输入
	inputLen := uint64(len(inputJSON))
	results, err := allocateFunc.Call(r.ctx, inputLen)
	if err != nil {
		return nil, fmt.Errorf("分配内存失败: %w", err)
	}
	inputPtr := uint32(results[0])

	// 将输入数据写入 WASM 内存
	ok := plugin.module.Memory().Write(inputPtr, inputJSON)
	if !ok {
		return nil, fmt.Errorf("写入输入数据失败")
	}

	// 调用 set_input 设置输入
	_, err = setInputFunc.Call(r.ctx, uint64(inputPtr), inputLen)
	if err != nil {
		return nil, fmt.Errorf("设置输入失败: %w", err)
	}

	// 调用 get_balance 执行逻辑
	results, err = getBalanceFunc.Call(r.ctx)
	if err != nil {
		return nil, fmt.Errorf("调用 get_balance 失败: %w", err)
	}

	// 解析返回值
	packed := results[0]
	outputPtr := uint32(packed >> 32)
	outputLen := uint32(packed & 0xFFFFFFFF)

	if outputLen == 0 {
		return nil, fmt.Errorf("插件返回空结果")
	}

	// 读取输出数据
	outputBytes, ok := plugin.module.Memory().Read(outputPtr, outputLen)
	if !ok {
		return nil, fmt.Errorf("读取输出数据失败")
	}

	// 检查是否为错误响应
	var errResp PluginError
	if err := json.Unmarshal(outputBytes, &errResp); err == nil && !errResp.Success {
		return nil, fmt.Errorf("插件错误: %s", errResp.Error)
	}

	// 解析余额响应
	var balanceResp BalanceResponse
	if err := json.Unmarshal(outputBytes, &balanceResp); err != nil {
		return nil, fmt.Errorf("解析余额响应失败: %w", err)
	}

	// 释放分配的内存
	if deallocateFunc != nil {
		deallocateFunc.Call(r.ctx, uint64(inputPtr), inputLen)
	}

	return &balanceResp, nil
}

// ConsumeUsage 提交租户用量消耗
func (r *WasmRuntime) ConsumeUsage(pluginName string, tenantID string, amount int64) (*ConsumeResponse, error) {
	r.mu.RLock()
	plugin, exists := r.plugins[pluginName]
	r.mu.RUnlock()

	if !exists {
		return nil, fmt.Errorf("插件 %s 未加载", pluginName)
	}

	// 构建输入 JSON
	input := map[string]interface{}{
		"tenantId":   tenantID,
		"amount":     amount,
		"envContent": plugin.config.EnvContent,
	}
	inputJSON, err := json.Marshal(input)
	if err != nil {
		return nil, fmt.Errorf("序列化输入失败: %w", err)
	}

	// 获取插件导出的函数
	allocateFunc := plugin.module.ExportedFunction("allocate")
	deallocateFunc := plugin.module.ExportedFunction("deallocate")
	setInputFunc := plugin.module.ExportedFunction("set_input")
	consumeUsageFunc := plugin.module.ExportedFunction("consume_usage")

	if allocateFunc == nil || setInputFunc == nil || consumeUsageFunc == nil {
		return nil, fmt.Errorf("插件缺少必要的导出函数")
	}

	// 分配内存用于存储输入
	inputLen := uint64(len(inputJSON))
	results, err := allocateFunc.Call(r.ctx, inputLen)
	if err != nil {
		return nil, fmt.Errorf("分配内存失败: %w", err)
	}
	inputPtr := uint32(results[0])

	// 将输入数据写入 WASM 内存
	ok := plugin.module.Memory().Write(inputPtr, inputJSON)
	if !ok {
		return nil, fmt.Errorf("写入输入数据失败")
	}

	// 调用 set_input 设置输入
	_, err = setInputFunc.Call(r.ctx, uint64(inputPtr), inputLen)
	if err != nil {
		return nil, fmt.Errorf("设置输入失败: %w", err)
	}

	// 调用 consume_usage 执行逻辑
	results, err = consumeUsageFunc.Call(r.ctx)
	if err != nil {
		return nil, fmt.Errorf("调用 consume_usage 失败: %w", err)
	}

	// 解析返回值
	packed := results[0]
	outputPtr := uint32(packed >> 32)
	outputLen := uint32(packed & 0xFFFFFFFF)

	if outputLen == 0 {
		return nil, fmt.Errorf("插件返回空结果")
	}

	// 读取输出数据
	outputBytes, ok := plugin.module.Memory().Read(outputPtr, outputLen)
	if !ok {
		return nil, fmt.Errorf("读取输出数据失败")
	}

	// 检查是否为错误响应
	var errResp PluginError
	if err := json.Unmarshal(outputBytes, &errResp); err == nil && !errResp.Success {
		return nil, fmt.Errorf("插件错误: %s", errResp.Error)
	}

	// 解析消耗响应
	var consumeResp ConsumeResponse
	if err := json.Unmarshal(outputBytes, &consumeResp); err != nil {
		return nil, fmt.Errorf("解析消耗响应失败: %w", err)
	}

	// 释放分配的内存
	if deallocateFunc != nil {
		deallocateFunc.Call(r.ctx, uint64(inputPtr), inputLen)
	}

	return &consumeResp, nil
}

// Close 关闭运行时，释放所有资源
func (r *WasmRuntime) Close() error {
	r.mu.Lock()
	defer r.mu.Unlock()

	// 关闭所有插件模块
	for name, plugin := range r.plugins {
		if err := plugin.module.Close(r.ctx); err != nil {
			r.logger.Error(fmt.Sprintf("[WasmRuntime] 关闭插件 %s 失败: %v", name, err))
		}
	}

	// 关闭运行时
	return r.runtime.Close(r.ctx)
}

// loadEnvFile 读取插件所在目录下的 .env 文件
func (r *WasmRuntime) loadEnvFile(pluginPath string) string {
	// 获取插件所在目录
	pluginDir := filepath.Dir(pluginPath)
	envPath := filepath.Join(pluginDir, ".env")

	// 读取 .env 文件
	data, err := os.ReadFile(envPath)
	if err != nil {
		r.logger.Debug(fmt.Sprintf("[WasmRuntime] 未找到 .env 文件: %s", envPath))
		return ""
	}

	r.logger.Info(fmt.Sprintf("[WasmRuntime] 已加载 .env 文件: %s", envPath))
	return strings.TrimSpace(string(data))
}
