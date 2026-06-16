# IUserToolsLibraryManager 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在用户维度维护一个内存级工具库池，支持按用户ID和智能体名称查询工具，工具库按需 fork 并复用。

**Architecture:** 接口定义在 `common/interfaces/`，实现在 `agents/` 模块。`GetToolsForUser` 负责懒加载：先查用户池，缺失则从 `IToolsManager` 取原始库，用 `IUserEnvsManager` 获取用户 envs 后 fork，再写入池并返回工具列表。用 `sync.RWMutex` 保证多会话并发安全。

**Tech Stack:** Go 1.25、ore 依赖注入、sync.RWMutex

---

## 文件清单

| 操作 | 文件 | 说明 |
|------|------|------|
| 新建 | `background/common/interfaces/user_tools_library_manager.go` | 接口定义 |
| 新建 | `background/agents/user_tools_library_manager.go` | 实现 |
| 新建 | `background/agents/user_tools_library_manager_test.go` | 单元测试 |
| 修改 | `background/agents/register.go` | 注册新接口 |
| 修改 | `background/common/serverIds/index.go` | 添加 GetUserToolsLibraryManager() |

---

### Task 1: 定义 IUserToolsLibraryManager 接口

**Files:**
- 新建: `background/common/interfaces/user_tools_library_manager.go`

- [ ] **Step 1: 创建接口文件**

```go
package interfaces

// IUserToolsLibraryManager 用户工具库池管理器接口
// 以用户ID为粒度维护内存中已 fork 的工具库，同一用户的所有会话共享同一工具池。
type IUserToolsLibraryManager interface {
	// GetToolsForUser 获取指定用户在指定智能体下可用的工具列表。
	// 若用户池中尚无某工具库的 fork，则自动从 IToolsManager 取得原始库，
	// 用用户环境变量 fork 后加入池，再返回。
	GetToolsForUser(userId string, agentName string) ([]ITools, error)

	// GetUserPool 获取指定用户的整个工具库池（调试/管理用）
	GetUserPool(userId string) []IToolsLibrary

	// ClearUserPool 清空指定用户的工具池（用户退出或需要重置时调用）
	ClearUserPool(userId string)
}
```

- [ ] **Step 2: 在 common 模块编译验证**

```bash
cd background/common && go build ./...
```

期望输出：无报错

- [ ] **Step 3: 提交**

```bash
git add background/common/interfaces/user_tools_library_manager.go
git commit -m "feat: 添加 IUserToolsLibraryManager 接口定义"
```

---

### Task 2: 实现 UserToolsLibraryManager

**Files:**
- 新建: `background/agents/user_tools_library_manager.go`

- [ ] **Step 1: 创建实现文件**

```go
package agents

import (
	"fmt"
	"sync"

	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
)

// UserToolsLibraryManager 用户工具库池管理器实现
type UserToolsLibraryManager struct {
	mu              sync.RWMutex
	// userPools 用户工具库池：userId -> 已 fork 的工具库列表
	userPools       map[string][]interfaces.IToolsLibrary
	toolsManager    interfaces.IToolsManager
	agentManager    interfaces.IAgentManager
	userEnvsManager interfaces.IUserEnvsManager
}

// NewUserToolsLibraryManager 创建用户工具库池管理器
func NewUserToolsLibraryManager() *UserToolsLibraryManager {
	return &UserToolsLibraryManager{
		userPools:       make(map[string][]interfaces.IToolsLibrary),
		toolsManager:    serverids.GetToolsManager(),
		agentManager:    serverids.GetAgentManager(),
		userEnvsManager: serverids.GetUserEnvsManager(),
	}
}

// findInPool 从用户池中查找指定 ID 的工具库（调用方持有读锁）
func (m *UserToolsLibraryManager) findInPool(userId string, libId string) interfaces.IToolsLibrary {
	for _, lib := range m.userPools[userId] {
		if lib.GetId() == libId {
			return lib
		}
	}
	return nil
}

// GetToolsForUser 获取指定用户在指定智能体下可用的工具列表
func (m *UserToolsLibraryManager) GetToolsForUser(userId string, agentName string) ([]interfaces.ITools, error) {
	agent := m.agentManager.GetAgent(agentName)
	if agent == nil {
		return nil, fmt.Errorf("智能体不存在: %s", agentName)
	}

	// 收集该智能体所需工具库（按库 ID 去重）
	allLibraries := m.toolsManager.GetToolLibrarys()
	neededLibIds := make(map[string]interfaces.IToolsLibrary)
	for _, toolName := range agent.Tools {
		for _, lib := range allLibraries {
			for _, t := range lib.GetTools() {
				if t.Name == toolName {
					neededLibIds[lib.GetId()] = lib
				}
			}
		}
	}

	// 确保每个所需工具库都有对应的用户 fork
	for libId, originalLib := range neededLibIds {
		m.mu.RLock()
		found := m.findInPool(userId, libId)
		m.mu.RUnlock()

		if found == nil {
			// 获取用户环境变量并 fork
			envs, err := m.userEnvsManager.GetEnvsByUserId(userId)
			if err != nil {
				envs = map[string]string{}
			}
			forked := originalLib.Fork(envs)

			m.mu.Lock()
			// 双重检查，防止并发重复 fork
			if m.findInPool(userId, libId) == nil {
				m.userPools[userId] = append(m.userPools[userId], forked)
			}
			m.mu.Unlock()
		}
	}

	// 从用户池中取出对应工具库，组装工具列表
	m.mu.RLock()
	defer m.mu.RUnlock()

	var result []interfaces.ITools
	seen := make(map[string]bool)
	for libId := range neededLibIds {
		lib := m.findInPool(userId, libId)
		if lib == nil {
			continue
		}
		for _, t := range lib.GetTools() {
			if !seen[t.Name] {
				seen[t.Name] = true
				result = append(result, interfaces.ITools{
					Name:        t.Name,
					Describe:    t.Describe,
					Params:      t.Params,
					ToolLibrary: lib,
				})
			}
		}
	}
	return result, nil
}

// GetUserPool 获取指定用户的整个工具库池
func (m *UserToolsLibraryManager) GetUserPool(userId string) []interfaces.IToolsLibrary {
	m.mu.RLock()
	defer m.mu.RUnlock()
	pool := m.userPools[userId]
	if pool == nil {
		return []interfaces.IToolsLibrary{}
	}
	result := make([]interfaces.IToolsLibrary, len(pool))
	copy(result, pool)
	return result
}

// ClearUserPool 清空指定用户的工具池
func (m *UserToolsLibraryManager) ClearUserPool(userId string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.userPools, userId)
}
```

- [ ] **Step 2: 在 agents 模块编译验证**

```bash
cd background/agents && go build ./...
```

期望输出：无报错

- [ ] **Step 3: 提交**

```bash
git add background/agents/user_tools_library_manager.go
git commit -m "feat: 实现 UserToolsLibraryManager"
```

---

### Task 3: 编写单元测试

**Files:**
- 新建: `background/agents/user_tools_library_manager_test.go`

- [ ] **Step 1: 创建测试文件（含 mock 结构体）**

```go
package agents

import (
	"fmt"
	"sync"
	"testing"

	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
)

// --- mock 工具库 ---

type mockToolsLibrary struct {
	id    string
	tools []interfaces.ITools
	envs  map[string]string
}

func (m *mockToolsLibrary) GetId() string                    { return m.id }
func (m *mockToolsLibrary) GetName() string                  { return m.id }
func (m *mockToolsLibrary) GetDescribe() string              { return "" }
func (m *mockToolsLibrary) GetToolsLibraryType() interfaces.ToolsLibraryType {
	return interfaces.ToolsLibraryTypeSystem
}
func (m *mockToolsLibrary) GetTools() []interfaces.ITools { return m.tools }
func (m *mockToolsLibrary) Call(_ *interfaces.ToolCallContext, _ map[string]interface{}) (interface{}, error) {
	return nil, nil
}
func (m *mockToolsLibrary) Fork(envs map[string]string) interfaces.IToolsLibrary {
	forked := &mockToolsLibrary{id: m.id, tools: m.tools, envs: envs}
	// 工具的 ToolLibrary 指向 forked 自身
	forked.tools = make([]interfaces.ITools, len(m.tools))
	for i, t := range m.tools {
		forked.tools[i] = interfaces.ITools{
			Name:        t.Name,
			Describe:    t.Describe,
			Params:      t.Params,
			ToolLibrary: forked,
		}
	}
	return forked
}

// --- mock IToolsManager ---

type mockToolsManager struct {
	libs []interfaces.IToolsLibrary
}

func (m *mockToolsManager) GetTools() []interfaces.ITools { return nil }
func (m *mockToolsManager) GetToolLibrarys() []interfaces.IToolsLibrary { return m.libs }
func (m *mockToolsManager) LoadToolsToMemory() error { return nil }
func (m *mockToolsManager) GetTool(_ string) (*interfaces.ITools, error) { return nil, nil }
func (m *mockToolsManager) ExecuteTool(_ *interfaces.ToolCallContext, _ map[string]interface{}) (string, error) {
	return "", nil
}
func (m *mockToolsManager) GetToolsForAgent(_ messages.Agent, _ *messages.IWorkflowStack) ([]interfaces.ITools, error) {
	return nil, nil
}
func (m *mockToolsManager) GetMcpToolsLibrarys() []interfaces.IMcpToolsLibrary { return nil }
func (m *mockToolsManager) AppendMcpClient(_ interfaces.MCPClientConfig) (*interfaces.IMcpToolsLibrary, error) {
	return nil, nil
}
func (m *mockToolsManager) UpdateMcpClient(_ string, _ interfaces.MCPClientConfig) (bool, error) {
	return false, nil
}
func (m *mockToolsManager) RemoveMcpClient(_ string) (*interfaces.IMcpToolsLibrary, error) {
	return nil, nil
}
func (m *mockToolsManager) GetMcpClientStatus(_ string) (bool, error)      { return false, nil }
func (m *mockToolsManager) GetAllMcpClientStatus() map[string]interfaces.McpClientStatus {
	return nil
}
func (m *mockToolsManager) GetAllMcpServices() ([]interfaces.McpServiceInfo, error) {
	return nil, nil
}

// --- mock IAgentManager ---

type mockAgentManager struct {
	agents map[string]*messages.Agent
}

func (m *mockAgentManager) GetAgents() []messages.Agent { return nil }
func (m *mockAgentManager) LoadAgentsToMemory() error   { return nil }
func (m *mockAgentManager) GetAgent(name string) *messages.Agent {
	a, ok := m.agents[name]
	if !ok {
		return nil
	}
	return a
}
func (m *mockAgentManager) CreateAgent(_ messages.Agent) (*messages.Agent, error) { return nil, nil }
func (m *mockAgentManager) DeleteAgent(_ string) error                             { return nil }
func (m *mockAgentManager) UpdateAgent(_ messages.Agent) error                    { return nil }
func (m *mockAgentManager) GetEnabledAgents() []messages.Agent                    { return nil }
func (m *mockAgentManager) DisableAgent(_ string) error                           { return nil }
func (m *mockAgentManager) EnableAgent(_ string) error                            { return nil }
func (m *mockAgentManager) GetSubAgents(_ messages.Agent) []messages.Agent        { return nil }
func (m *mockAgentManager) GetGroups() []messages.AgentGroup                      { return nil }
func (m *mockAgentManager) GetGroup(_ string) *messages.AgentGroup                { return nil }
func (m *mockAgentManager) CreateGroup(_, _, _ string) (*messages.AgentGroup, error) {
	return nil, nil
}
func (m *mockAgentManager) DeleteGroup(_ string) error                            { return nil }
func (m *mockAgentManager) RenameGroup(_, _ string) (*messages.AgentGroup, error) { return nil, nil }
func (m *mockAgentManager) UpdateGroup(_ string, _ map[string]interface{}) (*messages.AgentGroup, error) {
	return nil, nil
}
func (m *mockAgentManager) AddMemberToGroup(_, _ string) (*messages.AgentGroup, error) {
	return nil, nil
}
func (m *mockAgentManager) RemoveMemberFromGroup(_, _ string) (*messages.AgentGroup, error) {
	return nil, nil
}
func (m *mockAgentManager) GetGroupMembers(_ string) ([]string, error) { return nil, nil }
func (m *mockAgentManager) AddByDir(_ string) error                    { return nil }
func (m *mockAgentManager) GetRunAgentName(_ interfaces.RunAgentInfo) string { return "" }

// --- mock IUserEnvsManager ---

type mockUserEnvsManager struct {
	envs map[string]map[string]string // userId -> envs
}

func (m *mockUserEnvsManager) GetEnvsByUserId(userId string) (map[string]string, error) {
	if e, ok := m.envs[userId]; ok {
		return e, nil
	}
	return map[string]string{}, nil
}
func (m *mockUserEnvsManager) GetEnvsByUserName(_ string) (map[string]string, error) {
	return map[string]string{}, nil
}
func (m *mockUserEnvsManager) UpdateEnvByUserId(_, _, _ string) error { return nil }
func (m *mockUserEnvsManager) DeleteEnvByUserId(_, _ string) error    { return nil }
func (m *mockUserEnvsManager) AddEnvByUserId(_, _, _ string) error    { return nil }

// --- 辅助：直接构造 manager（绕过 serverids）---

func newTestManager(
	libs []interfaces.IToolsLibrary,
	agents map[string]*messages.Agent,
	envs map[string]map[string]string,
) *UserToolsLibraryManager {
	return &UserToolsLibraryManager{
		userPools:       make(map[string][]interfaces.IToolsLibrary),
		toolsManager:    &mockToolsManager{libs: libs},
		agentManager:    &mockAgentManager{agents: agents},
		userEnvsManager: &mockUserEnvsManager{envs: envs},
	}
}

// --- 测试用例 ---

// TestGetToolsForUser_AgentNotFound 智能体不存在时返回错误
func TestGetToolsForUser_AgentNotFound(t *testing.T) {
	m := newTestManager(nil, map[string]*messages.Agent{}, nil)
	_, err := m.GetToolsForUser("user1", "nonexistent")
	if err == nil {
		t.Fatal("期望返回错误，但 err 为 nil")
	}
}

// TestGetToolsForUser_ForkOnFirstCall 首次调用时自动 fork 工具库
func TestGetToolsForUser_ForkOnFirstCall(t *testing.T) {
	lib := &mockToolsLibrary{
		id: "lib1",
		tools: []interfaces.ITools{
			{Name: "tool_a", Describe: "工具A"},
		},
	}
	agent := &messages.Agent{Name: "agent1", Tools: []string{"tool_a"}}
	m := newTestManager(
		[]interfaces.IToolsLibrary{lib},
		map[string]*messages.Agent{"agent1": agent},
		map[string]map[string]string{"user1": {"KEY": "VALUE"}},
	)

	tools, err := m.GetToolsForUser("user1", "agent1")
	if err != nil {
		t.Fatalf("不期望出错: %v", err)
	}
	if len(tools) != 1 {
		t.Fatalf("期望 1 个工具，得到 %d", len(tools))
	}
	if tools[0].Name != "tool_a" {
		t.Fatalf("期望工具名 tool_a，得到 %s", tools[0].Name)
	}
	// 验证 fork 后工具库已使用用户 envs
	pool := m.GetUserPool("user1")
	if len(pool) != 1 {
		t.Fatalf("期望池中 1 个工具库，得到 %d", len(pool))
	}
	forkedLib := pool[0].(*mockToolsLibrary)
	if forkedLib.envs["KEY"] != "VALUE" {
		t.Fatalf("期望 envs[KEY]=VALUE，得到 %v", forkedLib.envs)
	}
}

// TestGetToolsForUser_ReuseForkedLib 第二次调用复用已 fork 的工具库
func TestGetToolsForUser_ReuseForkedLib(t *testing.T) {
	forkCount := 0
	lib := &mockToolsLibrary{id: "lib1", tools: []interfaces.ITools{{Name: "tool_b"}}}

	// 包装以计数 Fork 调用次数
	type countingLib struct {
		*mockToolsLibrary
		counter *int
	}
	type countingLibWrapped struct {
		interfaces.IToolsLibrary
		counter *int
	}

	// 使用闭包计数
	var originalFork = lib.Fork
	_ = originalFork

	agent := &messages.Agent{Name: "agent1", Tools: []string{"tool_b"}}
	m := newTestManager(
		[]interfaces.IToolsLibrary{lib},
		map[string]*messages.Agent{"agent1": agent},
		nil,
	)

	_, _ = m.GetToolsForUser("user1", "agent1")
	poolLen1 := len(m.GetUserPool("user1"))

	_, _ = m.GetToolsForUser("user1", "agent1")
	poolLen2 := len(m.GetUserPool("user1"))

	if poolLen1 != 1 || poolLen2 != 1 {
		t.Fatalf("期望两次调用后池中均为 1 个工具库，得到 %d 和 %d", poolLen1, poolLen2)
	}
	_ = forkCount
}

// TestGetUserPool_Empty 未使用的用户返回空切片
func TestGetUserPool_Empty(t *testing.T) {
	m := newTestManager(nil, map[string]*messages.Agent{}, nil)
	pool := m.GetUserPool("nobody")
	if len(pool) != 0 {
		t.Fatalf("期望空池，得到 %d 个", len(pool))
	}
}

// TestClearUserPool 清空后池为空
func TestClearUserPool(t *testing.T) {
	lib := &mockToolsLibrary{id: "lib1", tools: []interfaces.ITools{{Name: "tool_c"}}}
	agent := &messages.Agent{Name: "agent1", Tools: []string{"tool_c"}}
	m := newTestManager(
		[]interfaces.IToolsLibrary{lib},
		map[string]*messages.Agent{"agent1": agent},
		nil,
	)

	_, _ = m.GetToolsForUser("user1", "agent1")
	m.ClearUserPool("user1")
	pool := m.GetUserPool("user1")
	if len(pool) != 0 {
		t.Fatalf("期望清空后池为空，得到 %d 个", len(pool))
	}
}

// TestGetToolsForUser_Concurrent 并发调用不会重复 fork
func TestGetToolsForUser_Concurrent(t *testing.T) {
	lib := &mockToolsLibrary{id: "lib1", tools: []interfaces.ITools{{Name: "tool_d"}}}
	agent := &messages.Agent{Name: "agent1", Tools: []string{"tool_d"}}
	m := newTestManager(
		[]interfaces.IToolsLibrary{lib},
		map[string]*messages.Agent{"agent1": agent},
		nil,
	)

	var wg sync.WaitGroup
	errCh := make(chan error, 10)
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := m.GetToolsForUser("user1", "agent1")
			if err != nil {
				errCh <- fmt.Errorf("并发调用出错: %v", err)
			}
		}()
	}
	wg.Wait()
	close(errCh)
	for err := range errCh {
		t.Error(err)
	}
	pool := m.GetUserPool("user1")
	if len(pool) != 1 {
		t.Fatalf("并发后期望池中 1 个工具库，得到 %d", len(pool))
	}
}
```

- [ ] **Step 2: 运行测试，验证全部通过**

```bash
cd background/agents && go test ./... -run "TestGetToolsForUser|TestGetUserPool|TestClearUserPool" -v
```

期望输出：所有测试 PASS，无 FAIL

- [ ] **Step 3: 提交**

```bash
git add background/agents/user_tools_library_manager_test.go
git commit -m "test: 添加 UserToolsLibraryManager 单元测试"
```

---

### Task 4: 注册到 ore 容器并添加 serverIds 访问函数

**Files:**
- 修改: `background/agents/register.go`
- 修改: `background/common/serverIds/index.go`

- [ ] **Step 1: 在 register.go 末尾追加注册**

在 `background/agents/register.go` 的 `Register()` 函数中，在最后一个 `ore.RegisterFunc` 调用之后添加：

```go
	// 注册用户工具库池管理器
	ore.RegisterFunc[interfaces.IUserToolsLibraryManager](ore.Singleton, func(ctx context.Context) (interfaces.IUserToolsLibraryManager, context.Context) {
		return NewUserToolsLibraryManager(), ctx
	})
```

完整文件应如下：

```go
package agents

import (
	"context"

	"github.com/firasdarwish/ore"

	"power-claw-bot/common/interfaces"
)

func Register() {
	// 注册智能体管理器
	ore.RegisterFunc[interfaces.IAgentManager](ore.Singleton, func(ctx context.Context) (interfaces.IAgentManager, context.Context) {
		return NewAgentManager(), ctx
	})

	// 注册技能管理器
	ore.RegisterFunc[interfaces.ISkillManager](ore.Singleton, func(ctx context.Context) (interfaces.ISkillManager, context.Context) {
		return NewSkillManager(), ctx
	})

	// 注册工具管理器
	ore.RegisterFunc[interfaces.IToolsManager](ore.Singleton, func(ctx context.Context) (interfaces.IToolsManager, context.Context) {
		return NewToolsManager(), ctx
	})

	// 注册用户工具库池管理器
	ore.RegisterFunc[interfaces.IUserToolsLibraryManager](ore.Singleton, func(ctx context.Context) (interfaces.IUserToolsLibraryManager, context.Context) {
		return NewUserToolsLibraryManager(), ctx
	})
}
```

- [ ] **Step 2: 在 serverIds/index.go 末尾追加访问函数**

在 `background/common/serverIds/index.go` 的最后添加：

```go
func GetUserToolsLibraryManager() interfaces.IUserToolsLibraryManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IUserToolsLibraryManager](ctx)
	return v
}
```

- [ ] **Step 3: 编译整个 agents 模块验证**

```bash
cd background/agents && go build ./...
```

期望输出：无报错

- [ ] **Step 4: 再次运行全部测试**

```bash
cd background/agents && go test ./... -v
```

期望输出：所有测试 PASS

- [ ] **Step 5: 提交**

```bash
git add background/agents/register.go background/common/serverIds/index.go
git commit -m "feat: 注册 IUserToolsLibraryManager 并添加 serverIds 访问函数"
```
