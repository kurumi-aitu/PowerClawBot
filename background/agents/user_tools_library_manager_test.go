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

func (m *mockToolsLibrary) GetId() string               { return m.id }
func (m *mockToolsLibrary) GetName() string              { return m.id }
func (m *mockToolsLibrary) GetDescribe() string          { return "" }
func (m *mockToolsLibrary) GetToolsLibraryType() interfaces.ToolsLibraryType {
	return interfaces.ToolsLibraryTypeSystem
}
func (m *mockToolsLibrary) GetTools() []interfaces.ITools { return m.tools }
func (m *mockToolsLibrary) Call(_ *interfaces.ToolCallContext, _ map[string]interface{}) (interface{}, error) {
	return nil, nil
}
func (m *mockToolsLibrary) Fork(envs map[string]string) (interfaces.IToolsLibrary, error) {
	forked := &mockToolsLibrary{id: m.id, envs: envs}
	forked.tools = make([]interfaces.ITools, len(m.tools))
	for i, t := range m.tools {
		forked.tools[i] = interfaces.ITools{
			Name:        t.Name,
			Describe:    t.Describe,
			Params:      t.Params,
			ToolLibrary: forked,
		}
	}
	return forked, nil
}

// --- mock IToolsManager ---

type mockToolsManager struct {
	libs []interfaces.IToolsLibrary
}

func (m *mockToolsManager) GetTools() []interfaces.ITools                 { return nil }
func (m *mockToolsManager) GetToolLibrarys() []interfaces.IToolsLibrary   { return m.libs }
func (m *mockToolsManager) LoadToolsToMemory() error                      { return nil }
func (m *mockToolsManager) GetTool(_ string) (*interfaces.ITools, error)  { return nil, nil }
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
func (m *mockToolsManager) GetMcpClientStatus(_ string) (bool, error) { return false, nil }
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

func (m *mockAgentManager) GetAgents() []messages.Agent     { return nil }
func (m *mockAgentManager) LoadAgentsToMemory() error       { return nil }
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
func (m *mockAgentManager) DeleteGroup(_ string) error                             { return nil }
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
	envs map[string]map[string]string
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

// --- 辅助构造函数（绕过 serverids）---

func newTestManager(
	libs []interfaces.IToolsLibrary,
	agentMap map[string]*messages.Agent,
	envs map[string]map[string]string,
) *UserToolsLibraryManager {
	return &UserToolsLibraryManager{
		userPools:       make(map[string][]interfaces.IToolsLibrary),
		toolsManager:    &mockToolsManager{libs: libs},
		agentManager:    &mockAgentManager{agents: agentMap},
		userEnvsManager: &mockUserEnvsManager{envs: envs},
	}
}

// TestGetToolsForUser_AgentNotFound 智能体不存在时返回错误
func TestGetToolsForUser_AgentNotFound(t *testing.T) {
	m := newTestManager(nil, map[string]*messages.Agent{}, nil)
	_, err := m.GetToolsForUser("user1", "nonexistent")
	if err == nil {
		t.Fatal("期望返回错误，但 err 为 nil")
	}
}

// TestGetToolsForUser_ForkOnFirstCall 首次调用时自动 fork 工具库并使用用户 envs
func TestGetToolsForUser_ForkOnFirstCall(t *testing.T) {
	lib := &mockToolsLibrary{
		id:    "lib1",
		tools: []interfaces.ITools{{Name: "tool_a", Describe: "工具A"}},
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
	pool := m.GetUserPool("user1")
	if len(pool) != 1 {
		t.Fatalf("期望池中 1 个工具库，得到 %d", len(pool))
	}
	forkedLib := pool[0].(*mockToolsLibrary)
	if forkedLib.envs["KEY"] != "VALUE" {
		t.Fatalf("期望 envs[KEY]=VALUE，得到 %v", forkedLib.envs)
	}
}

// TestGetToolsForUser_ReuseForkedLib 第二次调用复用已 fork 的工具库（池大小不变）
func TestGetToolsForUser_ReuseForkedLib(t *testing.T) {
	lib := &mockToolsLibrary{id: "lib1", tools: []interfaces.ITools{{Name: "tool_b"}}}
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

// TestGetToolsForUser_Concurrent 并发调用不会重复 fork（池中仍只有 1 个工具库）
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
