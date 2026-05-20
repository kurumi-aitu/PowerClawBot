package mcps

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/env"
	"power-claw-bot/mcps/clients"
	"sync"
)

// McpManager MCP 客户端管理器
type McpManager struct {
	clients      map[string]clients.MCPClient
	clientStatus map[string]interfaces.McpClientStatus
	config       interfaces.IPowerClawConfig
	logger       interfaces.ILogger
	envManager   *env.EnvManager
	factory      *clients.MCPClientFactory
	mu           sync.RWMutex
}

// NewMcpManager 创建 MCP 客户端管理器
func NewMcpManager() *McpManager {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	envManager := serverids.GetProcessEnvManager()

	var em *env.EnvManager
	if envManager != nil {
		// 尝试类型转换
		if e, ok := envManager.(*env.EnvManager); ok {
			em = e
		}
	}

	return &McpManager{
		clients:      make(map[string]clients.MCPClient),
		clientStatus: make(map[string]interfaces.McpClientStatus),
		config:       config,
		logger:       logger,
		envManager:   em,
		factory:      &clients.MCPClientFactory{},
	}
}

// getConfigPath 获取配置文件路径
func (m *McpManager) getConfigPath() string {
	mcpDir := filepath.Join(m.config.GetRootDir(), "mcps")
	return filepath.Join(mcpDir, "mcp.json")
}

// readConfig 读取配置文件
func (m *McpManager) readConfig() map[string]interfaces.MCPClientConfig {
	configPath := m.getConfigPath()

	if _, err := os.Stat(configPath); os.IsNotExist(err) {
		return make(map[string]interfaces.MCPClientConfig)
	}

	data, err := os.ReadFile(configPath)
	if err != nil {
		if m.logger != nil {
			m.logger.Error("读取 MCP 配置文件失败", err)
		}
		return make(map[string]interfaces.MCPClientConfig)
	}

	var config struct {
		MCPServers map[string]interfaces.MCPClientConfig `json:"mcpServers"`
	}
	if err := json.Unmarshal(data, &config); err != nil {
		if m.logger != nil {
			m.logger.Error("解析 MCP 配置文件失败", err)
		}
		return make(map[string]interfaces.MCPClientConfig)
	}

	return config.MCPServers
}

// saveConfig 保存配置文件
func (m *McpManager) saveConfig(servers map[string]interfaces.MCPClientConfig) error {
	configPath := m.getConfigPath()
	mcpDir := filepath.Dir(configPath)

	if err := os.MkdirAll(mcpDir, 0755); err != nil {
		return err
	}

	config := struct {
		MCPServers map[string]interfaces.MCPClientConfig `json:"mcpServers"`
	}{
		MCPServers: servers,
	}

	data, err := json.MarshalIndent(config, "", "  ")
	if err != nil {
		return err
	}

	return os.WriteFile(configPath, data, 0644)
}

// LoadServices 加载所有的 MCP 客户端
func (m *McpManager) LoadServices() error {
	mcpConfig := m.readConfig()
	mcpDir := filepath.Join(m.config.GetRootDir(), "mcps")

	if len(mcpConfig) == 0 {
		if m.logger != nil {
			m.logger.Info("没有配置的 MCP 服务")
		}
		return nil
	}

	var wg sync.WaitGroup
	var mu sync.Mutex

	for serverName, serverConfig := range mcpConfig {
		wg.Add(1)
		go func(name string, config interfaces.MCPClientConfig) {
			defer wg.Done()

			if m.logger != nil {
				m.logger.Debug(fmt.Sprintf("[McpManager] Loading MCP client: %s", name))
			}

			client, err := m.factory.CreateClient(mcpDir, config, m.envManager)
			if err != nil {
				if m.logger != nil {
					m.logger.Error("创建 MCP 客户端失败 %s, %v", name, err)
				}
				mu.Lock()
				m.clientStatus[name] = interfaces.McpClientStatus{
					Connected: false,
					Error:     err.Error(),
				}
				mu.Unlock()
				return
			}

			if err := client.Connect(); err != nil {
				if m.logger != nil {
					m.logger.Error(fmt.Sprintf("连接 MCP 客户端失败 %s", name), err)
				}
				mu.Lock()
				m.clientStatus[name] = interfaces.McpClientStatus{
					Connected: false,
					Error:     err.Error(),
				}
				mu.Unlock()
				return
			}

			mu.Lock()
			m.clients[name] = client
			m.clientStatus[name] = interfaces.McpClientStatus{Connected: true}
			mu.Unlock()

			if m.logger != nil {
				m.logger.Info(fmt.Sprintf("MCP 客户端已加载: %s", name))
			}
		}(serverName, serverConfig)
	}

	wg.Wait()
	return nil
}

// GetClients 获取所有客户端
func (m *McpManager) GetClients() map[string]clients.MCPClient {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.clients
}

// GetToolLibrarys 获取所有工具库
func (m *McpManager) GetToolLibrarys() []interfaces.IMcpToolsLibrary {
	m.mu.RLock()
	defer m.mu.RUnlock()

	libraries := make([]interfaces.IMcpToolsLibrary, 0, len(m.clients))
	for _, client := range m.clients {
		libraries = append(libraries, client)
	}
	return libraries
}

// GetClient 获取指定客户端
func (m *McpManager) GetClient(name string) clients.MCPClient {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.clients[name]
}

// DisconnectAll 断开所有客户端连接
func (m *McpManager) DisconnectAll() {
	m.mu.Lock()
	defer m.mu.Unlock()

	for name, client := range m.clients {
		client.Disconnect()
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("断开 MCP 客户端: %s", name))
		}
	}

	m.clients = make(map[string]clients.MCPClient)
	m.clientStatus = make(map[string]interfaces.McpClientStatus)
}

// Disconnect 断开指定客户端连接
func (m *McpManager) Disconnect(name string) {
	m.mu.Lock()
	defer m.mu.Unlock()

	if client, ok := m.clients[name]; ok {
		client.Disconnect()
		delete(m.clients, name)
		delete(m.clientStatus, name)
	}
}

// ReloadServices 重新加载所有服务
func (m *McpManager) ReloadServices() error {
	m.DisconnectAll()
	return m.LoadServices()
}

// AddService 添加新的 MCP 服务
func (m *McpManager) AddService(config interfaces.MCPClientConfig) (interfaces.IMcpToolsLibrary, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	name := config.Name
	mcpDir := filepath.Join(m.config.GetRootDir(), "mcps")

	// 检查服务是否已存在
	if _, ok := m.clients[name]; ok {
		return nil, fmt.Errorf("服务 %s 已存在", name)
	}

	client, err := m.factory.CreateClient(mcpDir, config, m.envManager)
	if err != nil {
		m.clientStatus[name] = interfaces.McpClientStatus{
			Connected: false,
			Error:     err.Error(),
		}
		return nil, err
	}

	if err := client.Connect(); err != nil {
		m.clientStatus[name] = interfaces.McpClientStatus{
			Connected: false,
			Error:     err.Error(),
		}
		return nil, err
	}

	m.clients[name] = client
	m.clientStatus[name] = interfaces.McpClientStatus{Connected: true}

	// 保存配置
	servers := m.readConfig()
	servers[name] = config
	m.saveConfig(servers)

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("MCP 服务已添加: %s", name))
	}

	return client, nil
}

// UpdateService 更新 MCP 服务配置
func (m *McpManager) UpdateService(name string, config interfaces.MCPClientConfig) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	mcpDir := filepath.Join(m.config.GetRootDir(), "mcps")

	// 先断开旧连接
	if oldClient, ok := m.clients[name]; ok {
		oldClient.Disconnect()
		delete(m.clients, name)
	}

	client, err := m.factory.CreateClient(mcpDir, config, m.envManager)
	if err != nil {
		m.clientStatus[name] = interfaces.McpClientStatus{
			Connected: false,
			Error:     err.Error(),
		}
		return false, err
	}

	if err := client.Connect(); err != nil {
		m.clientStatus[name] = interfaces.McpClientStatus{
			Connected: false,
			Error:     err.Error(),
		}
		return false, err
	}

	m.clients[name] = client
	m.clientStatus[name] = interfaces.McpClientStatus{Connected: true}

	// 更新配置
	servers := m.readConfig()
	servers[name] = config
	m.saveConfig(servers)

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("MCP 服务已更新: %s", name))
	}

	return true, nil
}

// RemoveService 删除 MCP 服务
func (m *McpManager) RemoveService(name string) (interfaces.IMcpToolsLibrary, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	client, ok := m.clients[name]
	if !ok {
		return nil, nil
	}

	client.Disconnect()
	delete(m.clients, name)
	delete(m.clientStatus, name)

	// 从配置中删除
	servers := m.readConfig()
	delete(servers, name)
	m.saveConfig(servers)

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("MCP 服务已删除: %s", name))
	}

	return client, nil
}

// GetServiceStatus 获取服务连接状态
func (m *McpManager) GetServiceStatus(name string) interfaces.McpClientStatus {
	m.mu.RLock()
	defer m.mu.RUnlock()

	if status, ok := m.clientStatus[name]; ok {
		return status
	}
	return interfaces.McpClientStatus{
		Connected: false,
		Error:     "服务不存在",
	}
}

// GetAllServiceStatus 获取所有服务连接状态
func (m *McpManager) GetAllServiceStatus() map[string]interfaces.McpClientStatus {
	m.mu.RLock()
	defer m.mu.RUnlock()

	status := make(map[string]interfaces.McpClientStatus)
	for name, s := range m.clientStatus {
		status[name] = s
	}
	return status
}

// GetAllServices 获取所有服务（包含配置和状态）
func (m *McpManager) GetAllServices() ([]interfaces.McpServiceInfo, error) {
	mcpConfig := m.readConfig()
	allStatus := m.GetAllServiceStatus()

	services := make([]interfaces.McpServiceInfo, 0)
	for name, config := range mcpConfig {
		status, ok := allStatus[name]
		if !ok {
			status = interfaces.McpClientStatus{
				Connected: false,
				Error:     "未加载",
			}
		}
		services = append(services, interfaces.McpServiceInfo{
			Name:   name,
			Config: config,
			Status: status,
		})
	}

	return services, nil
}
