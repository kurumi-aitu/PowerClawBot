# Hook 插件机制设计计划书

## 1. 概述

### 1.1 目标

为 Power Claw Bot 后端添加一套可扩展的 Hook 插件机制，允许在会话执行的关键生命周期节点注入自定义逻辑。插件以独立进程或模块的形式存在，通过配置文件声明需要注册的 Hook 点。

### 1.2 Hook 点定义

| 序号 | Hook 点 | 触发时机 | 是否可中断 |
|------|---------|----------|-----------|
| 1 | `OnSessionStart` | 会话调用前（Runner.Run 入口） | ✅ 可返回错误中断执行 |
| 2 | `OnToolCallBefore` | 工具调用前（callFunction 解析参数后） | ✅ 可返回错误中断执行 |
| 3 | `OnToolCallAfter` | 工具调用后（callFunction 执行完成） | ❌ 仅通知，不中断 |
| 4 | `OnSessionEnd` | 会话结束（Runner.Run defer 阶段） | ❌ 仅通知，不中断 |

---

## 2. 架构设计

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                      Execute Engine                         │
│  ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌──────────┐ │
│  │  Runner    │  │ Session   │  │  Message  │  │  Tools   │ │
│  │  .Run()    │──│ Runtime   │──│  Runner   │──│  Manager │ │
│  └─────┬─────┘  └───────────┘  └───────────┘  └────┬─────┘ │
│        │                                            │       │
│        ▼                                            ▼       │
│  ┌─────────────────────────────────────────────────────────┐│
│  │              IExecuteHooker (接口层)                     ││
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ││
│  │  │OnSessionStart│  │OnToolCall    │  │OnToolCall    │  ││
│  │  │              │  │Before        │  │After         │  ││
│  │  └──────────────┘  └──────────────┘  └──────────────┘  ││
│  │  ┌──────────────┐                                      ││
│  │  │OnSessionEnd  │                                      ││
│  │  └──────────────┘                                      ││
│  └────────────────────────┬────────────────────────────────┘│
│                           │                                 │
└───────────────────────────┼─────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                   Plugin Manager                            │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Plugin Loader (扫描 plugins/ 目录)                  │   │
│  │  ┌───────────┐  ┌───────────┐  ┌───────────┐       │   │
│  │  │ Plugin A  │  │ Plugin B  │  │ Plugin C  │  ...   │   │
│  │  │ (Go Plugin│  │ (Go Plugin│  │ (gRPC)    │       │   │
│  │  │  .so)     │  │  .so)     │  │           │       │   │
│  │  └───────────┘  └───────────┘  └───────────┘       │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                 Plugins Directory                           │
│  <exe_dir>/plugins/                                        │
│  ├── plugin-a/                                             │
│  │   ├── plugin.yaml      (插件配置)                       │
│  │   ├── plugin.so        (Go Plugin 二进制)               │
│  │   └── .env             (环境变量，可选)                  │
│  ├── plugin-b/                                             │
│  │   ├── plugin.yaml                                       │
│  │   └── plugin.so                                         │
│  └── plugin-c/                                             │
│      ├── plugin.yaml                                       │
│      └── config.json       (gRPC 插件额外配置)             │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 接口设计

#### 2.2.1 IExecuteHooker 接口

```go
// IExecuteHooker 执行钩子管理器接口
// 管理所有 Hook 点的触发和插件调度
type IExecuteHooker interface {
    // OnSessionStart 会话调用前
    // 返回 error 时中断会话执行
    OnSessionStart(ctx *SessionHookContext) error

    // OnToolCallBefore 工具调用前
    // 返回 error 时中断工具调用，进入异常流程
    OnToolCallBefore(ctx *ToolHookContext) error

    // OnToolCallAfter 工具调用后
    // 仅通知，返回 error 仅记录日志
    OnToolCallAfter(ctx *ToolHookContext) error

    // OnSessionEnd 会话结束
    // 仅通知，返回 error 仅记录日志
    OnSessionEnd(ctx *SessionHookContext) error
}
```

#### 2.2.2 Hook 上下文结构

```go
// HookUserInfo Hook 上下文中的用户信息
type HookUserInfo struct {
    // 用户唯一标识符 (UUID)
    Id string `json:"id"`
    // 用户名（唯一）
    Username string `json:"username"`
    // 用户角色: "admin" | "user" | "tenant"
    Role string `json:"role"`
    // 绑定的入口 Agent 名称（可选）
    Agent string `json:"agent,omitempty"`
}

// SessionHookContext 会话级别的 Hook 上下文
type SessionHookContext struct {
    // 用户信息（必填）
    User HookUserInfo
    // 会话 ID
    SessionId string
    // 智能体名称
    AgentName string
    // 用户消息（仅 OnSessionStart 有值）
    UserMessage string
    // 会话开始时间戳
    StartTime int64
    // 扩展数据（插件间共享）
    Extra map[string]interface{}
}

// ToolHookContext 工具调用级别的 Hook 上下文
type ToolHookContext struct {
    // 用户信息（必填，从会话上下文继承）
    User HookUserInfo
    // 会话 ID
    SessionId string
    // 智能体名称
    AgentName string
    // 工具名称
    ToolName string
    // 工具调用 ID
    ToolCallId string
    // 工具参数（OnToolCallBefore 有值）
    Args map[string]interface{}
    // 工具调用结果（OnToolCallAfter 有值）
    Result string
    // 是否调用成功（OnToolCallAfter 有值）
    Success bool
    // 执行耗时毫秒（OnToolCallAfter 有值）
    DurationMs int64
    // 扩展数据
    Extra map[string]interface{}
}
```

#### 2.2.3 插件接口（Go Plugin 实现）

```go
// IHookPlugin 插件必须实现的接口
// Go Plugin 的 .so 文件必须导出符号 `HookPlugin` 实现此接口
type IHookPlugin interface {
    // Init 插件初始化
    // config: 从 plugin.yaml 读取的配置
    // logger: 日志记录器
    Init(config map[string]interface{}, logger ILogger) error

    // GetRegisteredHooks 返回该插件注册的 Hook 点列表
    GetRegisteredHooks() []HookPoint

    // OnSessionStart 会话调用前处理（如果注册了此 Hook）
    OnSessionStart(ctx *SessionHookContext) error

    // OnToolCallBefore 工具调用前处理（如果注册了此 Hook）
    OnToolCallBefore(ctx *ToolHookContext) error

    // OnToolCallAfter 工具调用后处理（如果注册了此 Hook）
    OnToolCallAfter(ctx *ToolHookContext) error

    // OnSessionEnd 会话结束处理（如果注册了此 Hook）
    OnSessionEnd(ctx *SessionHookContext) error

    // Destroy 插件销毁，释放资源
    Destroy() error
}

// HookPoint Hook 点枚举
type HookPoint string

const (
    HookPointSessionStart    HookPoint = "session_start"
    HookPointToolCallBefore  HookPoint = "tool_call_before"
    HookPointToolCallAfter   HookPoint = "tool_call_after"
    HookPointSessionEnd      HookPoint = "session_end"
)
```

---

## 3. 插件配置文件设计

### 3.1 plugin.yaml 格式

```yaml
# 插件元信息
name: "audit-logger"
version: "1.0.0"
description: "审计日志插件，记录所有会话和工具调用"

# 插件类型: "go_plugin" | "grpc"
type: "go_plugin"

# 注册的 Hook 点
hooks:
  - "session_start"
  - "tool_call_before"
  - "tool_call_after"
  - "session_end"

# 插件优先级（数字越小越先执行，默认 100）
priority: 100

# 插件自定义配置
config:
  log_path: "/var/log/audit.log"
  log_level: "info"
  include_args: true
  include_result: false

# gRPC 插件专用配置（type: "grpc" 时生效）
grpc:
  address: "localhost:50051"
  timeout_ms: 5000
  tls:
    enabled: false
    cert_file: ""
    key_file: ""
    ca_file: ""
```

### 3.2 配置字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `name` | string | ✅ | 插件唯一标识符 |
| `version` | string | ✅ | 插件版本号 |
| `description` | string | ❌ | 插件描述 |
| `type` | string | ✅ | 插件类型：`go_plugin` 或 `grpc` |
| `hooks` | string[] | ✅ | 注册的 Hook 点列表 |
| `priority` | int | ❌ | 执行优先级，默认 100 |
| `config` | map | ❌ | 插件自定义配置，透传给插件 Init |
| `grpc` | object | ❌ | gRPC 插件连接配置 |

---

## 4. 目录结构设计

### 4.1 新增文件

```
background/
├── common/
│   ├── interfaces/
│   │   └── execute_hooker.go      # IExecuteHooker + IHookPlugin + 上下文定义
│   └── enums/
│       └── hook_point.go          # HookPoint 枚举定义
├── hook/
│   ├── register.go                # ore 依赖注入注册
│   ├── execute_hooker.go          # IExecuteHooker 实现
│   ├── plugin_manager.go          # 插件管理器（加载、调度）
│   ├── plugin_loader.go           # 插件加载器（Go Plugin / gRPC）
│   ├── plugin_config.go           # 插件配置解析
│   ├── go_plugin_adapter.go       # Go Plugin 适配器
│   └── grpc_plugin_adapter.go     # gRPC 插件适配器（预留）
└── plugins/                       # 插件目录（与 exe 同级）
    └── example-plugin/
        ├── plugin.yaml
        ├── plugin.so
        └── .env
```

### 4.2 插件目录约定

插件目录位于 `<exe所在目录>/plugins/`，每个插件一个子目录：

```
<exe所在目录>/
└── plugins/
    ├── audit-logger/
    │   ├── plugin.yaml
    │   ├── audit-logger.so
    │   └── .env
    ├── rate-limiter/
    │   ├── plugin.yaml
    │   └── rate-limiter.so
    └── external-service/
        ├── plugin.yaml
        └── .env
```

---

## 5. 详细实现设计

### 5.1 ExecuteHooker 实现

```go
// ExecuteHooker 执行钩子管理器实现
type ExecuteHooker struct {
    pluginManager *PluginManager
    logger        interfaces.ILogger
}

// NewExecuteHooker 创建执行钩子管理器
func NewExecuteHooker(logger interfaces.ILogger) *ExecuteHooker {
    pluginManager := NewPluginManager(logger)
    return &ExecuteHooker{
        pluginManager: pluginManager,
        logger:        logger,
    }
}

// Init 初始化，加载所有插件
func (h *ExecuteHooker) Init() error {
    // 获取 exe 所在目录
    exePath, err := os.Executable()
    if err != nil {
        return fmt.Errorf("获取可执行文件路径失败: %w", err)
    }
    pluginsDir := filepath.Join(filepath.Dir(exePath), "plugins")

    // 加载所有插件
    return h.pluginManager.LoadPlugins(pluginsDir)
}

// OnSessionStart 会话调用前
func (h *ExecuteHooker) OnSessionStart(ctx *SessionHookContext) error {
    plugins := h.pluginManager.GetPluginsByHook(HookPointSessionStart)
    for _, p := range plugins {
        if err := p.OnSessionStart(ctx); err != nil {
            h.logger.Error(fmt.Sprintf("[ExecuteHooker] 插件 %s OnSessionStart 失败: %v", p.Name(), err))
            return err // 中断会话执行
        }
    }
    return nil
}

// OnToolCallBefore 工具调用前
func (h *ExecuteHooker) OnToolCallBefore(ctx *ToolHookContext) error {
    plugins := h.pluginManager.GetPluginsByHook(HookPointToolCallBefore)
    for _, p := range plugins {
        if err := p.OnToolCallBefore(ctx); err != nil {
            h.logger.Error(fmt.Sprintf("[ExecuteHooker] 插件 %s OnToolCallBefore 失败: %v", p.Name(), err))
            return err // 中断工具调用
        }
    }
    return nil
}

// OnToolCallAfter 工具调用后
func (h *ExecuteHooker) OnToolCallAfter(ctx *ToolHookContext) error {
    plugins := h.pluginManager.GetPluginsByHook(HookPointToolCallAfter)
    for _, p := range plugins {
        if err := p.OnToolCallAfter(ctx); err != nil {
            h.logger.Warn(fmt.Sprintf("[ExecuteHooker] 插件 %s OnToolCallAfter 警告: %v", p.Name(), err))
            // 不中断，仅记录
        }
    }
    return nil
}

// OnSessionEnd 会话结束
func (h *ExecuteHooker) OnSessionEnd(ctx *SessionHookContext) error {
    plugins := h.pluginManager.GetPluginsByHook(HookPointSessionEnd)
    for _, p := range plugins {
        if err := p.OnSessionEnd(ctx); err != nil {
            h.logger.Warn(fmt.Sprintf("[ExecuteHooker] 插件 %s OnSessionEnd 警告: %v", p.Name(), err))
            // 不中断，仅记录
        }
    }
    return nil
}
```

### 5.2 PluginManager 实现

```go
// PluginManager 插件管理器
type PluginManager struct {
    // 已加载的插件，按 Hook 点分组
    hookPlugins map[HookPoint][]IHookPlugin
    // 所有已加载的插件
    allPlugins  []IHookPlugin
    // 插件加载器
    loader      *PluginLoader
    logger      interfaces.ILogger
    mu          sync.RWMutex
}

// NewPluginManager 创建插件管理器
func NewPluginManager(logger interfaces.ILogger) *PluginManager {
    return &PluginManager{
        hookPlugins: make(map[HookPoint][]IHookPlugin),
        loader:      NewPluginLoader(logger),
        logger:      logger,
    }
}

// LoadPlugins 从指定目录加载所有插件
func (pm *PluginManager) LoadPlugins(pluginsDir string) error {
    // 检查目录是否存在
    if _, err := os.Stat(pluginsDir); os.IsNotExist(err) {
        pm.logger.Warn(fmt.Sprintf("[PluginManager] 插件目录不存在: %s", pluginsDir))
        return nil // 非错误，只是没有插件
    }

    // 遍历插件目录
    entries, err := os.ReadDir(pluginsDir)
    if err != nil {
        return fmt.Errorf("读取插件目录失败: %w", err)
    }

    for _, entry := range entries {
        if !entry.IsDir() {
            continue
        }

        pluginDir := filepath.Join(pluginsDir, entry.Name())
        configPath := filepath.Join(pluginDir, "plugin.yaml")

        // 检查配置文件是否存在
        if _, err := os.Stat(configPath); os.IsNotExist(err) {
            pm.logger.Debug(fmt.Sprintf("[PluginManager] 跳过目录 %s，无 plugin.yaml", entry.Name()))
            continue
        }

        // 加载插件
        if err := pm.loadPlugin(pluginDir, configPath); err != nil {
            pm.logger.Error(fmt.Sprintf("[PluginManager] 加载插件 %s 失败: %v", entry.Name(), err))
            // 继续加载其他插件，不中断
            continue
        }
    }

    pm.logger.Info(fmt.Sprintf("[PluginManager] 共加载 %d 个插件", len(pm.allPlugins)))
    return nil
}

// loadPlugin 加载单个插件
func (pm *PluginManager) loadPlugin(pluginDir string, configPath string) error {
    // 解析配置
    config, err := ParsePluginConfig(configPath)
    if err != nil {
        return fmt.Errorf("解析插件配置失败: %w", err)
    }

    // 根据类型加载插件
    var plugin IHookPlugin
    switch config.Type {
    case "go_plugin":
        plugin, err = pm.loader.LoadGoPlugin(pluginDir, config)
    case "grpc":
        plugin, err = pm.loader.LoadGrpcPlugin(config)
    default:
        return fmt.Errorf("不支持的插件类型: %s", config.Type)
    }

    if err != nil {
        return err
    }

    // 初始化插件
    if err := plugin.Init(config.Config, pm.logger); err != nil {
        return fmt.Errorf("初始化插件失败: %w", err)
    }

    // 注册到 Hook 点
    pm.mu.Lock()
    defer pm.mu.Unlock()

    registeredHooks := plugin.GetRegisteredHooks()
    for _, hook := range registeredHooks {
        pm.hookPlugins[hook] = append(pm.hookPlugins[hook], plugin)
    }
    pm.allPlugins = append(pm.allPlugins, plugin)

    pm.logger.Info(fmt.Sprintf("[PluginManager] 插件 %s 加载成功，注册 Hook: %v", config.Name, registeredHooks))
    return nil
}

// GetPluginsByHook 获取注册了指定 Hook 点的插件列表（按优先级排序）
func (pm *PluginManager) GetPluginsByHook(hook HookPoint) []IHookPlugin {
    pm.mu.RLock()
    defer pm.mu.RUnlock()
    return pm.hookPlugins[hook]
}

// Destroy 销毁所有插件
func (pm *PluginManager) Destroy() {
    pm.mu.Lock()
    defer pm.mu.Unlock()

    for _, plugin := range pm.allPlugins {
        if err := plugin.Destroy(); err != nil {
            pm.logger.Error(fmt.Sprintf("[PluginManager] 销毁插件失败: %v", err))
        }
    }
}
```

### 5.3 PluginLoader 实现

```go
// PluginLoader 插件加载器
type PluginLoader struct {
    logger interfaces.ILogger
}

// NewPluginLoader 创建插件加载器
func NewPluginLoader(logger interfaces.ILogger) *PluginLoader {
    return &PluginLoader{logger: logger}
}

// LoadGoPlugin 加载 Go Plugin
func (l *PluginLoader) LoadGoPlugin(pluginDir string, config *PluginConfig) (IHookPlugin, error) {
    // 查找 .so 文件
    soPath := filepath.Join(pluginDir, config.Name+".so")
    if _, err := os.Stat(soPath); os.IsNotExist(err) {
        // 尝试查找目录下唯一的 .so 文件
        soFiles, _ := filepath.Glob(filepath.Join(pluginDir, "*.so"))
        if len(soFiles) == 0 {
            return nil, fmt.Errorf("未找到插件 .so 文件: %s", pluginDir)
        }
        if len(soFiles) > 1 {
            return nil, fmt.Errorf("目录下存在多个 .so 文件，请指定: %s", pluginDir)
        }
        soPath = soFiles[0]
    }

    // 加载 Go Plugin
    plug, err := plugin.Open(soPath)
    if err != nil {
        return nil, fmt.Errorf("打开插件失败 %s: %w", soPath, err)
    }

    // 查找导出符号 "HookPlugin"
    symbol, err := plug.Lookup("HookPlugin")
    if err != nil {
        return nil, fmt.Errorf("插件缺少导出符号 'HookPlugin': %w", err)
    }

    // 类型断言为 HookPluginExport 结构
    exported, ok := symbol.(*HookPluginExport)
    if !ok {
        // 尝试值类型断言
        exportedVal, ok := symbol.(HookPluginExport)
        if !ok {
            return nil, fmt.Errorf("插件 'HookPlugin' 类型不匹配，期望 *HookPluginExport 或 HookPluginExport")
        }
        exported = &exportedVal
    }

    // 创建适配器
    adapter := NewGoPluginAdapter(exported)
    return adapter, nil
}

// LoadGrpcPlugin 加载 gRPC 插件（预留实现）
func (l *PluginLoader) LoadGrpcPlugin(config *PluginConfig) (IHookPlugin, error) {
    // TODO: 实现 gRPC 插件加载
    return nil, fmt.Errorf("gRPC 插件暂未实现")
}
```

### 5.4 GoPlugin 适配器

```go
// GoPluginAdapter Go Plugin 适配器
// 将 Go Plugin 的导出符号适配为 IHookPlugin 接口
type GoPluginAdapter struct {
    plugin          *plugin.Plugin
    registeredHooks []HookPoint
    config          map[string]interface{}
    exported        *HookPluginExport
}

// HookPluginExport Go Plugin 必须导出的符号结构
// 插件 .so 文件中需要导出:
//   var HookPlugin hook.HookPluginExport
type HookPluginExport struct {
    // Init 初始化函数
    Init func(config map[string]interface{}, logFunc func(level, msg string)) error
    // GetRegisteredHooks 获取注册的 Hook 点
    GetRegisteredHooks func() []string
    // OnSessionStart 会话开始（接收 JSON 序列化的 SessionHookContext）
    OnSessionStart func(sessionHookJSON string) error
    // OnToolCallBefore 工具调用前（接收 JSON 序列化的 ToolHookContext）
    OnToolCallBefore func(toolHookJSON string) error
    // OnToolCallAfter 工具调用后（接收 JSON 序列化的 ToolHookContext）
    OnToolCallAfter func(toolHookJSON string) error
    // OnSessionEnd 会话结束（接收 JSON 序列化的 SessionHookContext）
    OnSessionEnd func(sessionHookJSON string) error
    // Destroy 销毁
    Destroy func() error
}

// NewGoPluginAdapter 创建 Go Plugin 适配器
func NewGoPluginAdapter(exported *HookPluginExport) *GoPluginAdapter {
    adapter := &GoPluginAdapter{
        exported: exported,
    }
    // 解析注册的 Hook 点
    if exported.GetRegisteredHooks != nil {
        hooks := exported.GetRegisteredHooks()
        for _, h := range hooks {
            adapter.registeredHooks = append(adapter.registeredHooks, HookPoint(h))
        }
    }
    return adapter
}

// Name 获取插件名称
func (a *GoPluginAdapter) Name() string {
    // 从配置中获取名称
    if name, ok := a.config["name"].(string); ok {
        return name
    }
    return "unknown"
}

// Init 初始化插件
func (a *GoPluginAdapter) Init(config map[string]interface{}, logger ILogger) error {
    a.config = config
    if a.exported.Init != nil {
        logFunc := func(level, msg string) {
            switch level {
            case "debug":
                logger.Debug(msg)
            case "info":
                logger.Info(msg)
            case "warn":
                logger.Warn(msg)
            case "error":
                logger.Error(msg)
            }
        }
        return a.exported.Init(config, logFunc)
    }
    return nil
}

// GetRegisteredHooks 获取注册的 Hook 点
func (a *GoPluginAdapter) GetRegisteredHooks() []HookPoint {
    return a.registeredHooks
}

// OnSessionStart 会话开始
func (a *GoPluginAdapter) OnSessionStart(ctx *SessionHookContext) error {
    if a.exported.OnSessionStart != nil {
        jsonData, _ := json.Marshal(ctx)
        return a.exported.OnSessionStart(string(jsonData))
    }
    return nil
}

// OnToolCallBefore 工具调用前
func (a *GoPluginAdapter) OnToolCallBefore(ctx *ToolHookContext) error {
    if a.exported.OnToolCallBefore != nil {
        jsonData, _ := json.Marshal(ctx)
        return a.exported.OnToolCallBefore(string(jsonData))
    }
    return nil
}

// OnToolCallAfter 工具调用后
func (a *GoPluginAdapter) OnToolCallAfter(ctx *ToolHookContext) error {
    if a.exported.OnToolCallAfter != nil {
        jsonData, _ := json.Marshal(ctx)
        return a.exported.OnToolCallAfter(string(jsonData))
    }
    return nil
}

// OnSessionEnd 会话结束
func (a *GoPluginAdapter) OnSessionEnd(ctx *SessionHookContext) error {
    if a.exported.OnSessionEnd != nil {
        jsonData, _ := json.Marshal(ctx)
        return a.exported.OnSessionEnd(string(jsonData))
    }
    return nil
}

// Destroy 销毁插件
func (a *GoPluginAdapter) Destroy() error {
    if a.exported.Destroy != nil {
        return a.exported.Destroy()
    }
    return nil
}
```

### 5.5 PluginConfig 配置解析

```go
// PluginConfig 插件配置
type PluginConfig struct {
    // 插件名称
    Name string `yaml:"name"`
    // 版本
    Version string `yaml:"version"`
    // 描述
    Description string `yaml:"description"`
    // 插件类型: "go_plugin" | "grpc"
    Type string `yaml:"type"`
    // 注册的 Hook 点
    Hooks []HookPoint `yaml:"hooks"`
    // 优先级
    Priority int `yaml:"priority"`
    // 自定义配置
    Config map[string]interface{} `yaml:"config"`
    // gRPC 配置
    GrpcConfig *GrpcConfig `yaml:"grpc"`
}

// GrpcConfig gRPC 连接配置
type GrpcConfig struct {
    Address   string `yaml:"address"`
    TimeoutMs int    `yaml:"timeout_ms"`
    TLS       struct {
        Enabled  bool   `yaml:"enabled"`
        CertFile string `yaml:"cert_file"`
        KeyFile  string `yaml:"key_file"`
        CAFile   string `yaml:"ca_file"`
    } `yaml:"tls"`
}

// ParsePluginConfig 解析插件配置文件
func ParsePluginConfig(configPath string) (*PluginConfig, error) {
    data, err := os.ReadFile(configPath)
    if err != nil {
        return nil, fmt.Errorf("读取配置文件失败: %w", err)
    }

    var config PluginConfig
    if err := yaml.Unmarshal(data, &config); err != nil {
        return nil, fmt.Errorf("解析配置文件失败: %w", err)
    }

    // 验证必填字段
    if config.Name == "" {
        return nil, fmt.Errorf("插件名称不能为空")
    }
    if config.Type == "" {
        config.Type = "go_plugin" // 默认类型
    }
    if len(config.Hooks) == 0 {
        return nil, fmt.Errorf("至少注册一个 Hook 点")
    }
    if config.Priority == 0 {
        config.Priority = 100
    }

    return &config, nil
}
```

---

## 6. 集成方案

### 6.1 注入到 Runner

在 `Runner.Run()` 方法中集成 Hook 调用：

```go
// Run 运行执行引擎
func (r *Runner) Run(stacks *[]messages.IWorkflowStack, session interfaces.IMessageSession, agentName string) error {
    r.state = enums.WorkflowStateRunning

    // ===== Hook: OnSessionStart =====
    hooker := serverids.GetExecuteHooker()
    if hooker != nil {
        sessionUser := session.GetUser()
        hookCtx := &interfaces.SessionHookContext{
            User: interfaces.HookUserInfo{
                Id:       sessionUser.Id,
                Username: sessionUser.Username,
                Role:     sessionUser.Role,
                Agent:    sessionUser.Agent,
            },
            SessionId:   r.context.GetSessionId(),
            AgentName:   agentName,
            UserMessage: session.GetNewMessage(),
            StartTime:   time.Now().UnixMilli(),
            Extra:       make(map[string]interface{}),
        }
        if err := hooker.OnSessionStart(hookCtx); err != nil {
            return fmt.Errorf("会话启动被 Hook 中断: %w", err)
        }
    }

    // 保存上下文
    defer func() {
        // ===== Hook: OnSessionEnd =====
        if hooker != nil {
            sessionUser := session.GetUser()
            hookCtx := &interfaces.SessionHookContext{
                User: interfaces.HookUserInfo{
                    Id:       sessionUser.Id,
                    Username: sessionUser.Username,
                    Role:     sessionUser.Role,
                    Agent:    sessionUser.Agent,
                },
                SessionId: r.context.GetSessionId(),
                AgentName: agentName,
                Extra:     make(map[string]interface{}),
            }
            hooker.OnSessionEnd(hookCtx)
        }

        // 原有逻辑...
        r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), nil, enums.ChannelMessageTypeDone, messages.DoneEventData{
            SessionId: r.context.GetSessionId(),
        })
        r.messageMiddleware.ClearSessionMessages(r.context.GetSessionId())
        r.state = enums.WorkflowStateFinished
        r.workflowContextManager.SaveContext(r.context)
    }()

    // ... 原有逻辑 ...
}
```

### 6.2 注入到 callFunction

在 `Runner.callFunction()` 方法中集成 Hook 调用：

```go
// buildToolHookContext 构建工具调用 Hook 上下文
func (r *Runner) buildToolHookContext(
    agentContext interfaces.IAgentBuildMessageContext,
    toolCall messages.CallFunction,
) *interfaces.ToolHookContext {
    // 从会话中获取用户信息
    sessionUser := r.context.GetSessionUser()
    return &interfaces.ToolHookContext{
        User: interfaces.HookUserInfo{
            Id:       sessionUser.Id,
            Username: sessionUser.Username,
            Role:     sessionUser.Role,
            Agent:    sessionUser.Agent,
        },
        SessionId: r.context.GetSessionId(),
        AgentName: agentContext.GetAgent().Name,
        ToolName:  toolCall.Name,
        ToolCallId: toolCall.Id,
    }
}

// callFunction 调用单个工具函数
func (r *Runner) callFunction(stacks *[]messages.IWorkflowStack, agentContext interfaces.IAgentBuildMessageContext, toolCall messages.CallFunction) {
    // 解析工具参数
    var args map[string]interface{}
    if err := json.Unmarshal([]byte(toolCall.Arguments), &args); err != nil {
        args = make(map[string]interface{})
    }

    // ===== Hook: OnToolCallBefore =====
    hooker := serverids.GetExecuteHooker()
    if hooker != nil {
        hookCtx := r.buildToolHookContext(agentContext, toolCall)
        hookCtx.Args = args
        if err := hooker.OnToolCallBefore(hookCtx); err != nil {
            // Hook 中断工具调用
            agentContext.AppendToolResultMessage("Error: 工具调用被 Hook 中断: "+err.Error(), false, toolCall.Id)
            r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeToolCallFailed, messages.ToolCallFailedEventData{
                ToolName:  toolCall.Name,
                AgentName: agentContext.GetAgent().Name,
                Error:     err.Error(),
            })
            return
        }
    }

    // 推送"调用前"事件（原有逻辑）
    r.messageMiddleware.SendMessageEvent(r.context.GetSessionId(), agentContext.GetAgent(), enums.ChannelMessageTypeToolCallBefore, messages.ToolCallBeforeEventData{
        ToolName:  toolCall.Name,
        AgentName: agentContext.GetAgent().Name,
        Args:      truncateValue(args, r.config.GetChatSettings().ToolCallEventMaxChars),
    })

    // 调用工具
    startTime := time.Now().UnixMilli()
    r.logger.Debug(fmt.Sprintf("[Runner] 开始调用工具: %s", toolCall.Name))

    toolResult, err := agentContext.CallTool(stacks, toolCall.Name, toolCall.Id, args)
    durationMs := time.Now().UnixMilli() - startTime

    // ===== Hook: OnToolCallAfter =====
    if hooker != nil {
        hookCtx := r.buildToolHookContext(agentContext, toolCall)
        hookCtx.Args = args
        hookCtx.DurationMs = durationMs
        if err != nil {
            hookCtx.Result = err.Error()
            hookCtx.Success = false
        } else {
            hookCtx.Result = toolResult
            hookCtx.Success = true
        }
        hooker.OnToolCallAfter(hookCtx) // 仅通知，不检查错误
    }

    // ... 原有的成功/失败处理逻辑 ...
}
```

### 6.3 注册到 ore 容器

```go
// hook/register.go
package hook

import (
    "context"
    "github.com/firasdarwish/ore"
    "power-claw-bot/common/interfaces"
)

// Register 将执行钩子管理器注册到 ore 容器
func Register() {
    ore.RegisterFunc[interfaces.IExecuteHooker](ore.Singleton, func(ctx context.Context) (interfaces.IExecuteHooker, context.Context) {
        hooker := NewExecuteHooker()
        // 初始化加载插件
        if err := hooker.Init(); err != nil {
            // 插件加载失败仅记录警告，不影响主程序启动
            logger := hooker.GetLogger()
            if logger != nil {
                logger.Warn(fmt.Sprintf("[Hook] 插件初始化警告: %v", err))
            }
        }
        return hooker, ctx
    })
}
```

### 6.4 serverIds 添加获取方法

```go
// common/serverIds/index.go 中添加

// GetExecuteHooker 获取执行钩子管理器
func GetExecuteHooker() interfaces.IExecuteHooker {
    ctx := context.Background()
    v, _ := ore.Get[interfaces.IExecuteHooker](ctx)
    return v
}
```

---

## 7. Go Plugin 开发示例

### 7.1 插件目录结构

```
plugins/
└── audit-logger/
    ├── plugin.yaml
    ├── main.go
    ├── go.mod
    └── go.sum
```

### 7.2 插件配置

```yaml
# plugins/audit-logger/plugin.yaml
name: "audit-logger"
version: "1.0.0"
description: "审计日志插件"
type: "go_plugin"
hooks:
  - "session_start"
  - "tool_call_before"
  - "tool_call_after"
  - "session_end"
priority: 100
config:
  log_path: "./logs/audit.log"
  include_args: true
```

### 7.3 插件代码

```go
// plugins/audit-logger/main.go
package main

import (
    "encoding/json"
    "fmt"
    "os"
    "sync"
    "time"
)

// logFunc 全局日志函数（由宿主注入）
var logFunc func(level, msg string)

// config 插件配置
var config map[string]interface{}

// auditFile 审计日志文件
var auditFile *os.File
var mu sync.Mutex

// UserInfo 用户信息（与宿主 interfaces.HookUserInfo 对应）
type UserInfo struct {
    Id       string `json:"id"`
    Username string `json:"username"`
    Role     string `json:"role"`
    Agent    string `json:"agent,omitempty"`
}

// SessionHookData 会话 Hook 数据（JSON 序列化）
type SessionHookData struct {
    User        UserInfo `json:"user"`
    SessionId   string   `json:"sessionId"`
    AgentName   string   `json:"agentName"`
    UserMessage string   `json:"userMessage,omitempty"`
    Extra       string   `json:"extra,omitempty"`
}

// ToolHookData 工具调用 Hook 数据（JSON 序列化）
type ToolHookData struct {
    User       UserInfo `json:"user"`
    SessionId  string   `json:"sessionId"`
    AgentName  string   `json:"agentName"`
    ToolName   string   `json:"toolName"`
    ToolCallId string   `json:"toolCallId"`
    Args       string   `json:"args,omitempty"`
    Result     string   `json:"result,omitempty"`
    Success    bool     `json:"success"`
    DurationMs int64    `json:"durationMs"`
}

// HookPlugin 导出符号，必须实现 IHookPlugin 接口
var HookPlugin = struct {
    Init               func(config map[string]interface{}, log func(level, msg string)) error
    GetRegisteredHooks func() []string
    OnSessionStart     func(sessionHookJSON string) error
    OnToolCallBefore   func(toolHookJSON string) error
    OnToolCallAfter    func(toolHookJSON string) error
    OnSessionEnd       func(sessionHookJSON string) error
    Destroy            func() error
}{
    Init:               initPlugin,
    GetRegisteredHooks: getRegisteredHooks,
    OnSessionStart:     onSessionStart,
    OnToolCallBefore:   onToolCallBefore,
    OnToolCallAfter:    onToolCallAfter,
    OnSessionEnd:       onSessionEnd,
    Destroy:            destroy,
}

func initPlugin(cfg map[string]interface{}, log func(level, msg string)) error {
    config = cfg
    logFunc = log

    logPath, _ := config["log_path"].(string)
    if logPath == "" {
        logPath = "./logs/audit.log"
    }

    var err error
    auditFile, err = os.OpenFile(logPath, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
    if err != nil {
        return fmt.Errorf("打开审计日志文件失败: %w", err)
    }

    logFunc("info", "[audit-logger] 插件初始化成功")
    return nil
}

func getRegisteredHooks() []string {
    return []string{"session_start", "tool_call_before", "tool_call_after", "session_end"}
}

func onSessionStart(sessionHookJSON string) error {
    var data SessionHookData
    if err := json.Unmarshal([]byte(sessionHookJSON), &data); err != nil {
        return fmt.Errorf("解析会话 Hook 数据失败: %w", err)
    }

    writeLog(map[string]interface{}{
        "event":      "session_start",
        "userId":     data.User.Id,
        "username":   data.User.Username,
        "userRole":   data.User.Role,
        "sessionId":  data.SessionId,
        "agentName":  data.AgentName,
        "userMessage": data.UserMessage,
        "timestamp":  time.Now().Format(time.RFC3339),
    })
    return nil
}

func onToolCallBefore(toolHookJSON string) error {
    var data ToolHookData
    if err := json.Unmarshal([]byte(toolHookJSON), &data); err != nil {
        return fmt.Errorf("解析工具 Hook 数据失败: %w", err)
    }

    includeArgs, _ := config["include_args"].(bool)
    entry := map[string]interface{}{
        "event":      "tool_call_before",
        "userId":     data.User.Id,
        "username":   data.User.Username,
        "userRole":   data.User.Role,
        "sessionId":  data.SessionId,
        "agentName":  data.AgentName,
        "toolName":   data.ToolName,
        "toolCallId": data.ToolCallId,
        "timestamp":  time.Now().Format(time.RFC3339),
    }
    if includeArgs {
        entry["args"] = data.Args
    }
    writeLog(entry)
    return nil
}

func onToolCallAfter(toolHookJSON string) error {
    var data ToolHookData
    if err := json.Unmarshal([]byte(toolHookJSON), &data); err != nil {
        return fmt.Errorf("解析工具 Hook 数据失败: %w", err)
    }

    writeLog(map[string]interface{}{
        "event":      "tool_call_after",
        "userId":     data.User.Id,
        "username":   data.User.Username,
        "userRole":   data.User.Role,
        "sessionId":  data.SessionId,
        "agentName":  data.AgentName,
        "toolName":   data.ToolName,
        "toolCallId": data.ToolCallId,
        "success":    data.Success,
        "durationMs": data.DurationMs,
        "timestamp":  time.Now().Format(time.RFC3339),
    })
    return nil
}

func onSessionEnd(sessionHookJSON string) error {
    var data SessionHookData
    if err := json.Unmarshal([]byte(sessionHookJSON), &data); err != nil {
        return fmt.Errorf("解析会话 Hook 数据失败: %w", err)
    }

    writeLog(map[string]interface{}{
        "event":     "session_end",
        "userId":    data.User.Id,
        "username":  data.User.Username,
        "userRole":  data.User.Role,
        "sessionId": data.SessionId,
        "agentName": data.AgentName,
        "timestamp": time.Now().Format(time.RFC3339),
    })
    return nil
}

func destroy() error {
    if auditFile != nil {
        return auditFile.Close()
    }
    return nil
}

func writeLog(entry map[string]interface{}) {
    mu.Lock()
    defer mu.Unlock()

    data, _ := json.Marshal(entry)
    auditFile.Write(append(data, '\n'))
}
```

### 7.4 编译插件

```bash
# 编译为 Go Plugin（.so 文件）
cd plugins/audit-logger
go build -buildmode=plugin -o audit-logger.so main.go
```

---

## 8. gRPC 插件协议设计（预留）

### 8.1 Proto 定义

```protobuf
syntax = "proto3";
package hook_plugin;

service HookPluginService {
    rpc Init(InitRequest) returns (InitResponse);
    rpc GetRegisteredHooks(GetHooksRequest) returns (GetHooksResponse);
    rpc OnSessionStart(SessionHookRequest) returns (HookResponse);
    rpc OnToolCallBefore(ToolHookRequest) returns (HookResponse);
    rpc OnToolCallAfter(ToolHookRequest) returns (HookResponse);
    rpc OnSessionEnd(SessionHookRequest) returns (HookResponse);
    rpc Destroy(DestroyRequest) returns (DestroyResponse);
}

message InitRequest {
    map<string, string> config = 1;
}

message InitResponse {
    bool success = 1;
    string error = 2;
}

message GetHooksRequest {}

message GetHooksResponse {
    repeated string hooks = 1;
}

message SessionHookRequest {
    string session_id = 1;
    string username = 2;
    string agent_name = 3;
    string user_message = 4;
    string extra_json = 5;
}

message ToolHookRequest {
    string session_id = 1;
    string tool_name = 2;
    string tool_call_id = 3;
    string args_json = 4;
    string result = 5;
    bool success = 6;
    int64 duration_ms = 7;
}

message HookResponse {
    bool success = 1;
    string error = 2;
}

message DestroyRequest {}
message DestroyResponse {}
```

---

## 9. 实现步骤

### 阶段一：基础框架（预计 2 天）

1. **定义接口和数据结构**
   - 创建 `background/common/interfaces/execute_hooker.go`
   - 定义 `IExecuteHooker`、`IHookPlugin`、上下文结构

2. **实现 PluginConfig 配置解析**
   - 创建 `background/hook/plugin_config.go`
   - 实现 YAML 配置解析

3. **实现 PluginLoader**
   - 创建 `background/hook/plugin_loader.go`
   - 实现 Go Plugin 加载逻辑

### 阶段二：核心实现（预计 2 天）

4. **实现 PluginManager**
   - 创建 `background/hook/plugin_manager.go`
   - 实现插件加载、注册、调度

5. **实现 ExecuteHooker**
   - 创建 `background/hook/execute_hooker.go`
   - 实现四个 Hook 点的触发逻辑

6. **注册到 ore 容器**
   - 创建 `background/hook/register.go`
   - 修改 `background/common/serverIds/index.go`

### 阶段三：集成（预计 1 天）

7. **集成到 Runner**
   - 修改 `background/execute/runner.go`
   - 在 `Run()` 和 `callFunction()` 中添加 Hook 调用

8. **主程序注册**
   - 修改主入口，调用 `hook.Register()`

### 阶段四：示例和测试（预计 1 天）

9. **创建示例插件**
   - 创建 `plugins/example-plugin/` 目录
   - 实现审计日志示例插件

10. **编写单元测试**
    - 测试插件加载
    - 测试 Hook 触发流程
    - 测试错误中断逻辑

---

## 10. 注意事项

### 10.1 Go Plugin 限制

- Go Plugin 必须与主程序使用**完全相同**的 Go 版本和依赖版本编译
- Go Plugin 目前仅支持 Linux 和 macOS（Windows 需要特殊处理）
- 插件 .so 文件较大，加载时会占用较多内存

### 10.2 错误处理策略

| Hook 点 | 错误处理 |
|---------|---------|
| `OnSessionStart` | 返回 error → 中断会话，向用户返回错误 |
| `OnToolCallBefore` | 返回 error → 中断工具调用，追加工具错误结果 |
| `OnToolCallAfter` | 返回 error → 仅记录警告日志，不影响流程 |
| `OnSessionEnd` | 返回 error → 仅记录警告日志，不影响流程 |

### 10.3 性能考虑

- 插件按优先级顺序串行执行，不并行
- 每个 Hook 点建议设置超时（默认 5 秒）
- 插件不应阻塞主流程，长时间操作应异步处理

### 10.4 安全考虑

- 插件目录应有适当的文件权限控制
- 插件配置中的敏感信息（如 API Key）应通过 `.env` 文件注入
- gRPC 插件应支持 TLS 加密连接

---

## 11. 未来扩展

- [ ] 支持插件热重载
- [ ] 支持插件动态启用/禁用
- [ ] 支持插件间通过 Extra 数据通信
- [ ] 提供插件管理 API（列表、状态、配置）
- [ ] 支持 WebAssembly 插件（复用现有 wasm 运行时）
- [ ] 插件市场和在线安装
