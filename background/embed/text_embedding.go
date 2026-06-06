package embed

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"power-claw-bot/common/config"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/env"
	"strings"
	"sync"
	"time"

)

// jsonRpcRequest JSON-RPC 请求格式
type jsonRpcRequest struct {
	JSONRPC string                 `json:"jsonrpc"`
	Method  string                 `json:"method"`
	Params  map[string]interface{} `json:"params"`
	ID      int                    `json:"id"`
}

// jsonRpcResponse JSON-RPC 响应格式
type jsonRpcResponse struct {
	JSONRPC string `json:"jsonrpc"`
	Result  struct {
		Embedding []float64 `json:"embedding"`
	} `json:"result"`
	Error *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
	ID int `json:"id"`
}

// pendingRequest 待处理的请求
type pendingRequest struct {
	resolve func([]float64)
	reject  func(error)
}

// TextEmbedding 文本向量转换实现类
// 通过 JSON-RPC 协议调用 Python 后端进行文本向量化
type TextEmbedding struct {
	pythonProcess *exec.Cmd
	stdin         io.WriteCloser
	stdout        io.ReadCloser
	requestID     int
	pendingMap    map[int]*pendingRequest
	mu            sync.Mutex
	isInitialized bool
	initMu        sync.Mutex
	initDone      chan struct{}
	logger        interfaces.ILogger
	envManager    *env.EnvManager
	config        interfaces.IPowerClawConfig
	knowledgeDir  string
	pythonDir     string
	embeddConfig  config.EmbedConfig
}

// NewTextEmbedding 创建文本嵌入实例
func NewTextEmbedding() *TextEmbedding {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	envManager := serverids.GetProcessEnvManager()

	var em *env.EnvManager
	if envManager != nil {
		if e, ok := envManager.(*env.EnvManager); ok {
			em = e
		}
	}

	knowledgeDir := filepath.Join(config.GetRootDir(), "knowledge")
	pythonDir := filepath.Join(knowledgeDir, "python")

	return &TextEmbedding{
		pendingMap:   make(map[int]*pendingRequest),
		initDone:     make(chan struct{}),
		logger:       logger,
		envManager:   em,
		config:       config,
		knowledgeDir: knowledgeDir,
		pythonDir:    pythonDir,
		embeddConfig: config.GetEmbedConfig(),
	}
}

// Initialize 初始化文本嵌入服务（公共方法，供外部调用）
func (te *TextEmbedding) Initialize() error {
	return te.ensureInitialized()
}

// ensureInitialized 确保 Python 进程已初始化
func (te *TextEmbedding) ensureInitialized() error {
	if te.isInitialized {
		return nil
	}

	te.initMu.Lock()
	defer te.initMu.Unlock()

	// 双重检查
	if te.isInitialized {
		return nil
	}

	return te.doInitialize()
}

// doInitialize 执行初始化
func (te *TextEmbedding) doInitialize() error {
	executePath := filepath.Join(te.config.GetRootDir(), "knowledge", "python", "main.py")

	if _, err := os.Stat(executePath); os.IsNotExist(err) {
		return fmt.Errorf("没有配置外部可执行文件或者脚本入口文件路径")
	}

	// 确保 uv 已初始化
	if err := te.ensureUvInitialized(executePath); err != nil {
		return fmt.Errorf("UV 初始化失败: %w", err)
	}

	// 构建命令参数
	args := []string{
		"run", "python", "main.py",
		"--embedding-mode", string(te.embeddConfig.EmbeddingMode),
		"--root-dir", filepath.Join(te.config.GetRootDir(), "knowledge", ".cache"),
		"--model-name", te.embeddConfig.ModelName,
		"--api-key", te.embeddConfig.OpenAIAPIKey,
	}

	te.pythonProcess = exec.Command("uv", args...)
	te.pythonProcess.Dir = filepath.Dir(executePath)

	te.logger.Info(fmt.Sprintf("Python 进程命令: %s", strings.Join(args, " ")))

	// 设置环境变量
	env := os.Environ()
	env = append(env, "PYTHONIOENCODING=utf-8")
	if te.envManager != nil {
		uvPATH, err := te.envManager.JoinUvPATH(os.Getenv("PATH"))
		if err == nil {
			env = append(env, "PATH="+uvPATH)
		}
	}
	te.pythonProcess.Env = env

	var err error
	te.stdin, err = te.pythonProcess.StdinPipe()
	if err != nil {
		return fmt.Errorf("创建 stdin 管道失败: %w", err)
	}

	te.stdout, err = te.pythonProcess.StdoutPipe()
	if err != nil {
		return fmt.Errorf("创建 stdout 管道失败: %w", err)
	}

	// 监听 stderr
	stderr, _ := te.pythonProcess.StderrPipe()
	if stderr != nil {
		go func() {
			scanner := bufio.NewScanner(stderr)
			for scanner.Scan() {
				if te.logger != nil {
					te.logger.Error("[Python stderr] %s", scanner.Text())
				}
			}
		}()
	}

	if err := te.pythonProcess.Start(); err != nil {
		return fmt.Errorf("启动 Python 进程失败: %w", err)
	}

	// 启动读取 goroutine
	go te.readLoop()

	// 监听进程退出
	go func() {
		if err := te.pythonProcess.Wait(); err != nil {
			if te.logger != nil {
				te.logger.Error("Python 进程退出", err)
			}
		}
		te.cleanup()
	}()

	// 等待进程启动
	time.Sleep(1 * time.Second)

	te.isInitialized = true
	close(te.initDone)
	return nil
}

// ensureUvInitialized 确保 Python 项目已被 uv 初始化
func (te *TextEmbedding) ensureUvInitialized(executePath string) error {
	projectDir := filepath.Dir(executePath)
	uvLockPath := filepath.Join(projectDir, "uv.lock")
	venvPath := filepath.Join(projectDir, ".venv")

	// 如果 uv.lock 或 .venv 存在，认为已经初始化
	if _, err := os.Stat(uvLockPath); err == nil {
		return nil
	}
	if _, err := os.Stat(venvPath); err == nil {
		return nil
	}

	if te.envManager == nil {
		if te.logger != nil {
			te.logger.Warn("[TextEmbedding] UV 未初始化且 envManager 为空，跳过初始化")
		}
		return nil
	}

	if te.logger != nil {
		te.logger.Info("[TextEmbedding] 正在初始化 UV 项目...")
	}

	uvPATH, err := te.envManager.JoinUvPATH(os.Getenv("PATH"))
	if err != nil {
		return err
	}

	env := append(os.Environ(), "PATH="+uvPATH)

	// 检查是否存在 pyproject.toml
	pyprojectPath := filepath.Join(projectDir, "pyproject.toml")
	if _, err := os.Stat(pyprojectPath); os.IsNotExist(err) {
		if te.logger != nil {
			te.logger.Info("[TextEmbedding] 未找到 pyproject.toml，运行 uv init...")
		}
		cmd := exec.Command("uv", "init")
		cmd.Dir = projectDir
		cmd.Env = env
		if output, err := cmd.CombinedOutput(); err != nil {
			return fmt.Errorf("uv init 失败: %s %w", string(output), err)
		}
	}

	// 运行 uv sync
	if te.logger != nil {
		te.logger.Info("[TextEmbedding] 正在运行 uv sync...")
	}
	cmd := exec.Command("uv", "sync")
	cmd.Dir = projectDir
	cmd.Env = env
	output, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("uv sync 失败: %s %w", string(output), err)
	}

	if te.logger != nil {
		te.logger.Info("[TextEmbedding] UV 项目初始化成功")
	}
	return nil
}

// readLoop 读取 stdout 数据的循环
func (te *TextEmbedding) readLoop() {
	scanner := bufio.NewScanner(te.stdout)
	// 设置较大的缓冲区
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)

	for scanner.Scan() {
		line := scanner.Text()
		if line == "" {
			continue
		}

		var response jsonRpcResponse
		if err := json.Unmarshal([]byte(line), &response); err != nil {
			if te.logger != nil {
				te.logger.Error("解析 JSON-RPC 响应失败", fmt.Errorf("%s: %w", line, err))
			}
			continue
		}

		te.handleResponse(&response)
	}
}

// handleResponse 处理 JSON-RPC 响应
func (te *TextEmbedding) handleResponse(response *jsonRpcResponse) {
	te.mu.Lock()
	pending, ok := te.pendingMap[response.ID]
	if ok {
		delete(te.pendingMap, response.ID)
	}
	te.mu.Unlock()

	if !ok {
		if te.logger != nil {
			te.logger.Warn(fmt.Sprintf("收到未知请求 ID 的响应: %d", response.ID))
		}
		return
	}

	if response.Error != nil {
		pending.reject(fmt.Errorf("JSON-RPC Error %d: %s", response.Error.Code, response.Error.Message))
	} else {
		pending.resolve(response.Result.Embedding)
	}
}

// sendRequest 发送 JSON-RPC 请求
func (te *TextEmbedding) sendRequest(method string, params map[string]interface{}) ([]float64, error) {
	if err := te.ensureInitialized(); err != nil {
		return nil, err
	}

	te.mu.Lock()
	te.requestID++
	id := te.requestID
	te.mu.Unlock()

	request := jsonRpcRequest{
		JSONRPC: "2.0",
		Method:  method,
		Params:  params,
		ID:      id,
	}

	data, err := json.Marshal(request)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}

	resultChan := make(chan []float64, 1)
	errChan := make(chan error, 1)

	te.mu.Lock()
	te.pendingMap[id] = &pendingRequest{
		resolve: func(result []float64) {
			resultChan <- result
		},
		reject: func(err error) {
			errChan <- err
		},
	}
	te.mu.Unlock()

	// 设置超时
	timer := time.AfterFunc(30*time.Second, func() {
		te.mu.Lock()
		if pending, ok := te.pendingMap[id]; ok {
			delete(te.pendingMap, id)
			pending.reject(fmt.Errorf("请求超时"))
		}
		te.mu.Unlock()
	})
	defer timer.Stop()

	// 发送请求
	if _, err := te.stdin.Write(append(data, '\n')); err != nil {
		te.mu.Lock()
		delete(te.pendingMap, id)
		te.mu.Unlock()
		return nil, fmt.Errorf("发送请求失败: %w", err)
	}

	// 等待响应
	select {
	case result := <-resultChan:
		return result, nil
	case err := <-errChan:
		return nil, err
	}
}

// Embed 文本向量转换
func (te *TextEmbedding) Embed(text string) ([]float64, error) {
	// 处理空字符串：返回零向量（768 维）
	if text == "" || len(text) == 0 {
		return make([]float64, 768), nil
	}

	result, err := te.sendRequest("embed", map[string]interface{}{"text": text})
	if err != nil {
		return nil, err
	}
	return result, nil
}

// Embeds 批量文本向量转换
func (te *TextEmbedding) Embeds(texts []string) ([][]float64, error) {
	results := make([][]float64, len(texts))
	for i, text := range texts {
		embedding, err := te.Embed(text)
		if err != nil {
			return nil, fmt.Errorf("嵌入文本 %d 失败: %w", i, err)
		}
		results[i] = embedding
	}
	return results, nil
}

// cleanup 清理资源
func (te *TextEmbedding) cleanup() {
	te.isInitialized = false

	te.mu.Lock()
	for id, pending := range te.pendingMap {
		pending.reject(fmt.Errorf("Python 进程已终止"))
		delete(te.pendingMap, id)
	}
	te.mu.Unlock()

	if te.stdin != nil {
		te.stdin.Close()
	}
	if te.pythonProcess != nil && te.pythonProcess.Process != nil {
		te.pythonProcess.Process.Kill()
	}
}

// Destroy 销毁实例
func (te *TextEmbedding) Destroy() {
	te.cleanup()
}
