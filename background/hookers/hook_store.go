package hookers

import (
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"power-claw-bot/common/interfaces"

	"gopkg.in/yaml.v3"
)

// HookStore 钩子存储（基于目录的插件加载）
// 支持 message/tenant 子目录结构
type HookStore struct {
	config    interfaces.IPowerClawConfig
	logger    interfaces.ILogger
	hooks     map[string]*HookRegistration // hookName -> hook registration
	mu        sync.RWMutex
	hookType  string // "message" 或 "tenant"
}

// NewHookStore 创建钩子存储
// hookType: "message" 或 "tenant"，用于指定扫描的子目录
func NewHookStore(config interfaces.IPowerClawConfig, logger interfaces.ILogger, hookType string) *HookStore {
	return &HookStore{
		config:   config,
		logger:   logger,
		hooks:    make(map[string]*HookRegistration),
		hookType: hookType,
	}
}

// Initialize 初始化存储，从 hooks/<hookType> 目录加载所有钩子
func (s *HookStore) Initialize() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	hooksDir := s.getHooksDirectory()

	// 确保 hooks 目录存在
	if err := os.MkdirAll(hooksDir, 0755); err != nil {
		return fmt.Errorf("创建 hooks 目录失败: %w", err)
	}

	// 扫描 hooks 目录下的子目录
	entries, err := os.ReadDir(hooksDir)
	if err != nil {
		return fmt.Errorf("读取 hooks 目录失败: %w", err)
	}

	loadedCount := 0
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}

		hookName := entry.Name()
		hookDir := filepath.Join(hooksDir, hookName)

		hookReg, err := s.loadHookFromDir(hookName, hookDir)
		if err != nil {
			if s.logger != nil {
				s.logger.Error(fmt.Sprintf("[HookStore] 加载钩子 %s 失败", hookName), err)
			}
			continue
		}

		s.hooks[hookName] = hookReg
		loadedCount++
	}

	if s.logger != nil {
		s.logger.Info(fmt.Sprintf("[HookStore] 成功加载 %d 个 %s 钩子", loadedCount, s.hookType))
	}

	return nil
}

// GetAllHooks 获取所有已加载的钩子注册信息
func (s *HookStore) GetAllHooks() map[string]*HookRegistration {
	s.mu.RLock()
	defer s.mu.RUnlock()
	result := make(map[string]*HookRegistration, len(s.hooks))
	for k, v := range s.hooks {
		result[k] = v
	}
	return result
}

// loadHookFromDir 从目录加载钩子配置
func (s *HookStore) loadHookFromDir(hookName string, hookDir string) (*HookRegistration, error) {
	configPath := filepath.Join(hookDir, "hook.yaml")

	// 读取 YAML 配置
	data, err := os.ReadFile(configPath)
	if err != nil {
		return nil, fmt.Errorf("读取配置文件失败: %w", err)
	}

	// 解析 YAML
	var hookConfig HookConfig
	if err := yaml.Unmarshal(data, &hookConfig); err != nil {
		return nil, fmt.Errorf("解析配置文件失败: %w", err)
	}

	// 验证必填字段
	if hookConfig.Name == "" {
		hookConfig.Name = hookName
	}
	if hookConfig.HookType == "" {
		return nil, fmt.Errorf("hookType 不能为空")
	}
	if len(hookConfig.HookPoints) == 0 {
		return nil, fmt.Errorf("hookPoints 不能为空")
	}

	// Enable 默认为 true（Go bool 默认值是 false，需要显式处理）
	// 如果 YAML 中没有明确设置 enable 字段，默认启用
	if !hookConfig.Enable {
		// 检查 YAML 中是否明确设置了 enable 字段
		var rawConfig map[string]interface{}
		if err := yaml.Unmarshal(data, &rawConfig); err == nil {
			if _, exists := rawConfig["enable"]; !exists {
				hookConfig.Enable = true
			}
		}
	}

	// 验证 hookType
	if !isValidHookType(hookConfig.HookType) {
		return nil, fmt.Errorf("无效的 hookType: %s", hookConfig.HookType)
	}

	// grpc 类型必须有 command 字段
	if hookConfig.HookType == HookTypeGrpc && hookConfig.Command == "" {
		return nil, fmt.Errorf("grpc 类型必须配置 command 字段")
	}

	// 验证 hookPoints
	for _, point := range hookConfig.HookPoints {
		if !IsValidTriggerType(point) {
			return nil, fmt.Errorf("无效的 hookPoint: %s", point)
		}
	}

	// 检查 hook.so 是否存在（goPlugin 类型）
	pluginPath := ""
	if hookConfig.HookType == HookTypeGoPlugin {
		soPath := filepath.Join(hookDir, "hook.so")
		if _, err := os.Stat(soPath); err != nil {
			return nil, fmt.Errorf("goPlugin 类型需要 hook.so 文件: %w", err)
		}
		pluginPath = soPath
	}

	// 构建 HookRegistration
	hookReg := &HookRegistration{
		Id:         hookName,
		Name:       hookConfig.Name,
		Describe:   hookConfig.Describe,
		HookType:   hookConfig.HookType,
		HookPoints: hookConfig.HookPoints,
		Enable:     hookConfig.Enable,
		Command:    hookConfig.Command,
		Endpoint:   hookConfig.Endpoint,
		ConfigPath: configPath,
		PluginPath: pluginPath,
		Extra:      hookConfig.Extra,
		CreateTime: time.Now().UnixMilli(),
		UpdateTime: time.Now().UnixMilli(),
	}

	return hookReg, nil
}

// FindMatchingHooks 查找匹配的钩子
func (s *HookStore) FindMatchingHooks(triggerType HookTriggerType, toolName string) []*HookRegistration {
	s.mu.RLock()
	defer s.mu.RUnlock()

	var result []*HookRegistration

	for _, hook := range s.hooks {
		// 检查是否启用
		if !hook.Enable {
			continue
		}

		// 检查触发点类型
		matched := false
		for _, point := range hook.HookPoints {
			if point == triggerType {
				matched = true
				break
			}
		}
		if !matched {
			continue
		}

		// 检查匹配规则
		// 仅当 toolName 非空（工具级钩子）时，才检查 targetTool 匹配
		// toolName 为空表示 session 级钩子，不需要匹配 targetTool
		if toolName != "" && hook.Extra != nil {
			if targetTool, ok := hook.Extra["targetTool"].(string); ok && targetTool != "" && targetTool != toolName {
				continue
			}
		}

		result = append(result, hook)
	}

	return result
}

// getHooksDirectory 获取 hooks 目录路径
// 路径格式: config.rootDir / hooks / <hookType>
func (s *HookStore) getHooksDirectory() string {
	return filepath.Join(s.config.GetRootDir(), "hooks", s.hookType)
}

// isValidHookType 验证钩子类型是否有效
func isValidHookType(hookType HookType) bool {
	switch hookType {
	case HookTypeGoPlugin, HookTypeGrpc, HookTypeWebhook:
		return true
	default:
		return false
	}
}

// IsValidTriggerType 验证触发点类型是否有效
func IsValidTriggerType(triggerType HookTriggerType) bool {
	switch triggerType {
	case HookTriggerBeforeSessionMessage,
		HookTriggerAfterSessionMessage,
		HookTriggerBeforeTool,
		HookTriggerAfterTool:
		return true
	default:
		return false
	}
}
