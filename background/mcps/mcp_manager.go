package mcps

import (
	"context"
	"encoding/json"
	"fmt"
	"power-claw-bot/common/database"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/env"
	"power-claw-bot/mcps/clients"
	"sync"
	"time"

	sq "github.com/Masterminds/squirrel"
	"github.com/google/uuid"
)

// mcpServiceRow MCP 服务数据库行（对应 mcp_services 表）
type mcpServiceRow struct {
	ID            string  `db:"id"`
	Name          string  `db:"name"`
	Description   *string `db:"description"`
	TransportType string  `db:"transport_type"`
	Command       *string `db:"command"`
	Args          *string `db:"args"` // JSON
	URL           *string `db:"url"`
	Env           *string `db:"env"` // JSON
	Timeout       int     `db:"timeout"`
	Shell         bool    `db:"shell"`
	Dependency    *string `db:"dependency"`
	Version       *string `db:"version"`
	IsEnabled     bool    `db:"is_enabled"`
	CreatedAt     int64   `db:"created_at"`
	UpdatedAt     int64   `db:"updated_at"`
}

// McpManager MCP 客户端管理器（数据库版本）
type McpManager struct {
	db           database.IDatabase
	clients      map[string]clients.MCPClient
	clientStatus map[string]interfaces.McpClientStatus
	logger       interfaces.ILogger
	envManager   *env.EnvManager
	mu           sync.RWMutex
}

// NewMcpManager 创建 MCP 客户端管理器
func NewMcpManager() *McpManager {
	logger := serverids.GetLogger()
	db := serverids.GetDataBase()
	envManager := serverids.GetProcessEnvManager()

	var em *env.EnvManager
	if envManager != nil {
		if e, ok := envManager.(*env.EnvManager); ok {
			em = e
		}
	}

	return &McpManager{
		db:           db,
		clients:      make(map[string]clients.MCPClient),
		clientStatus: make(map[string]interfaces.McpClientStatus),
		logger:       logger,
		envManager:   em,
	}
}

// LoadServices 从数据库加载所有启用的 MCP 服务并连接
func (m *McpManager) LoadServices() error {
	ctx := context.Background()
	services, err := m.dbListEnabled(ctx)
	if err != nil {
		return fmt.Errorf("加载 MCP 服务配置失败: %w", err)
	}

	if len(services) == 0 {
		if m.logger != nil {
			m.logger.Info("[McpManager] 没有配置的 MCP 服务")
		}
		return nil
	}

	var wg sync.WaitGroup
	var mu sync.Mutex

	for _, row := range services {
		wg.Add(1)
		go func(svcRow *mcpServiceRow) {
			defer wg.Done()

			config := rowToMCPClientConfig(svcRow)
			name := svcRow.Name

			client, err := (&clients.MCPClientFactory{}).CreateClient(config, m.envManager)
			if err != nil {
				if m.logger != nil {
					m.logger.Error(fmt.Sprintf("[McpManager] 创建 MCP 客户端失败 %s", name), err)
				}
				mu.Lock()
				m.clientStatus[name] = interfaces.McpClientStatus{Connected: false, Error: err.Error()}
				mu.Unlock()
				return
			}

			if err := client.Connect(); err != nil {
				if m.logger != nil {
					m.logger.Error(fmt.Sprintf("[McpManager] 连接 MCP 客户端失败 %s", name), err)
				}
				mu.Lock()
				m.clientStatus[name] = interfaces.McpClientStatus{Connected: false, Error: err.Error()}
				mu.Unlock()
				return
			}

			mu.Lock()
			m.clients[name] = client
			m.clientStatus[name] = interfaces.McpClientStatus{Connected: true}
			mu.Unlock()

			if m.logger != nil {
				m.logger.Info(fmt.Sprintf("[McpManager] MCP 客户端已加载: %s", name))
			}
		}(row)
	}

	wg.Wait()
	return nil
}

// AddService 添加新的 MCP 服务
func (m *McpManager) AddService(config interfaces.MCPClientConfig) (interfaces.IMcpToolsLibrary, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	name := config.Name
	if _, ok := m.clients[name]; ok {
		return nil, fmt.Errorf("服务 %s 已存在", name)
	}

	ctx := context.Background()
	if err := m.dbCreate(ctx, config); err != nil {
		return nil, err
	}

	client, err := (&clients.MCPClientFactory{}).CreateClient(config, m.envManager)
	if err != nil {
		m.clientStatus[name] = interfaces.McpClientStatus{Connected: false, Error: err.Error()}
		return nil, err
	}

	if err := client.Connect(); err != nil {
		m.clientStatus[name] = interfaces.McpClientStatus{Connected: false, Error: err.Error()}
		return nil, err
	}

	m.clients[name] = client
	m.clientStatus[name] = interfaces.McpClientStatus{Connected: true}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[McpManager] MCP 服务已添加: %s", name))
	}
	return client, nil
}

// UpdateService 更新 MCP 服务配置
func (m *McpManager) UpdateService(name string, config interfaces.MCPClientConfig) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	ctx := context.Background()
	if err := m.dbUpdate(ctx, name, config); err != nil {
		return false, err
	}

	if oldClient, ok := m.clients[name]; ok {
		oldClient.Disconnect()
		delete(m.clients, name)
	}

	client, err := (&clients.MCPClientFactory{}).CreateClient(config, m.envManager)
	if err != nil {
		m.clientStatus[name] = interfaces.McpClientStatus{Connected: false, Error: err.Error()}
		return false, err
	}

	if err := client.Connect(); err != nil {
		m.clientStatus[name] = interfaces.McpClientStatus{Connected: false, Error: err.Error()}
		return false, err
	}

	m.clients[name] = client
	m.clientStatus[name] = interfaces.McpClientStatus{Connected: true}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[McpManager] MCP 服务已更新: %s", name))
	}
	return true, nil
}

// RemoveService 删除 MCP 服务
func (m *McpManager) RemoveService(name string) (interfaces.IMcpToolsLibrary, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	ctx := context.Background()
	if err := m.dbDelete(ctx, name); err != nil {
		return nil, err
	}

	client, ok := m.clients[name]
	if ok {
		client.Disconnect()
		delete(m.clients, name)
		delete(m.clientStatus, name)
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[McpManager] MCP 服务已删除: %s", name))
	}
	return client, nil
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
			m.logger.Info(fmt.Sprintf("[McpManager] 断开 MCP 客户端: %s", name))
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

// ReloadService 重新加载指定服务（断开后重新连接）
func (m *McpManager) ReloadService(name string) error {
	m.mu.Lock()

	// 断开旧连接
	if oldClient, ok := m.clients[name]; ok {
		oldClient.Disconnect()
		delete(m.clients, name)
	}
	delete(m.clientStatus, name)
	m.mu.Unlock()

	// 从数据库读取配置
	ctx := context.Background()
	b := database.NewBuilder(m.db.GetDialect())
	query, args, err := b.Select("*").From("mcp_services").Where(sq.Eq{"name": name}).ToSql()
	if err != nil {
		m.mu.Lock()
		m.clientStatus[name] = interfaces.McpClientStatus{Connected: false, Error: "读取配置失败: " + err.Error()}
		m.mu.Unlock()
		return err
	}
	var rows []*mcpServiceRow
	if err := m.db.SelectContext(ctx, &rows, query, args...); err != nil {
		m.mu.Lock()
		m.clientStatus[name] = interfaces.McpClientStatus{Connected: false, Error: "读取配置失败: " + err.Error()}
		m.mu.Unlock()
		return err
	}
	if len(rows) == 0 {
		return fmt.Errorf("服务 %s 不存在", name)
	}

	// 创建新客户端并连接
	config := rowToMCPClientConfig(rows[0])
	client, err := (&clients.MCPClientFactory{}).CreateClient(config, m.envManager)
	if err != nil {
		m.mu.Lock()
		m.clientStatus[name] = interfaces.McpClientStatus{Connected: false, Error: err.Error()}
		m.mu.Unlock()
		return err
	}

	if err := client.Connect(); err != nil {
		m.mu.Lock()
		m.clientStatus[name] = interfaces.McpClientStatus{Connected: false, Error: err.Error()}
		m.mu.Unlock()
		return err
	}

	m.mu.Lock()
	m.clients[name] = client
	m.clientStatus[name] = interfaces.McpClientStatus{Connected: true}
	m.mu.Unlock()

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("[McpManager] MCP 服务已重载: %s", name))
	}
	return nil
}

// GetServiceStatus 获取服务连接状态
func (m *McpManager) GetServiceStatus(name string) interfaces.McpClientStatus {
	m.mu.RLock()
	defer m.mu.RUnlock()

	if status, ok := m.clientStatus[name]; ok {
		return status
	}
	return interfaces.McpClientStatus{Connected: false, Error: "服务不存在"}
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
	ctx := context.Background()
	rows, err := m.dbListAll(ctx)
	if err != nil {
		return nil, err
	}

	allStatus := m.GetAllServiceStatus()
	services := make([]interfaces.McpServiceInfo, 0, len(rows))
	for _, row := range rows {
		config := rowToMCPClientConfig(row)
		status, ok := allStatus[row.Name]
		if !ok {
			status = interfaces.McpClientStatus{Connected: false, Error: "未加载"}
		}
		services = append(services, interfaces.McpServiceInfo{
			Name:   row.Name,
			Config: config,
			Status: status,
		})
	}
	return services, nil
}

// ---------------------------------------------------------------------------
// 数据库操作方法
// ---------------------------------------------------------------------------

func (m *McpManager) dbListAll(ctx context.Context) ([]*mcpServiceRow, error) {
	b := database.NewBuilder(m.db.GetDialect())
	query, args, err := b.Select("*").From("mcp_services").OrderBy("name ASC").ToSql()
	if err != nil {
		return nil, err
	}
	var rows []*mcpServiceRow
	if err := m.db.SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, err
	}
	return rows, nil
}

func (m *McpManager) dbListEnabled(ctx context.Context) ([]*mcpServiceRow, error) {
	b := database.NewBuilder(m.db.GetDialect())
	query, args, err := b.Select("*").From("mcp_services").Where(sq.Eq{"is_enabled": true}).ToSql()
	if err != nil {
		return nil, err
	}
	var rows []*mcpServiceRow
	if err := m.db.SelectContext(ctx, &rows, query, args...); err != nil {
		return nil, err
	}
	return rows, nil
}

func (m *McpManager) dbCreate(ctx context.Context, config interfaces.MCPClientConfig) error {
	b := database.NewBuilder(m.db.GetDialect())
	now := time.Now().UnixMilli()
	row := mcpClientConfigToRow(config, now)
	if row.ID == "" {
		row.ID = uuid.New().String()
	}

	query, args, err := b.Insert("mcp_services").
		Columns("id", "name", "description", "transport_type", "command", "args", "url",
			"env", "timeout", "shell", "dependency", "version", "is_enabled", "created_at", "updated_at").
		Values(row.ID, row.Name, row.Description, row.TransportType, row.Command, row.Args, row.URL,
			row.Env, row.Timeout, row.Shell, row.Dependency, row.Version,
			row.IsEnabled, row.CreatedAt, row.UpdatedAt).
		ToSql()
	if err != nil {
		return err
	}
	_, err = m.db.ExecContext(ctx, query, args...)
	return err
}

func (m *McpManager) dbUpdate(ctx context.Context, name string, config interfaces.MCPClientConfig) error {
	b := database.NewBuilder(m.db.GetDialect())
	now := time.Now().UnixMilli()
	row := mcpClientConfigToRow(config, now)

	query, args, err := b.Update("mcp_services").
		Set("transport_type", row.TransportType).
		Set("command", row.Command).
		Set("args", row.Args).
		Set("url", row.URL).
		Set("env", row.Env).
		Set("timeout", row.Timeout).
		Set("shell", row.Shell).
		Set("dependency", row.Dependency).
		Set("version", row.Version).
		Set("is_enabled", row.IsEnabled).
		Set("updated_at", row.UpdatedAt).
		Where(sq.Eq{"name": name}).
		ToSql()
	if err != nil {
		return err
	}
	_, err = m.db.ExecContext(ctx, query, args...)
	return err
}

func (m *McpManager) dbDelete(ctx context.Context, name string) error {
	b := database.NewBuilder(m.db.GetDialect())
	query, args, err := b.Delete("mcp_services").Where(sq.Eq{"name": name}).ToSql()
	if err != nil {
		return err
	}
	_, err = m.db.ExecContext(ctx, query, args...)
	return err
}

// ---------------------------------------------------------------------------
// 数据转换
// ---------------------------------------------------------------------------

func rowToMCPClientConfig(row *mcpServiceRow) interfaces.MCPClientConfig {
	cfg := interfaces.MCPClientConfig{
		ID:            row.ID,
		Name:          row.Name,
		TransportType: interfaces.MCPTransportType(row.TransportType),
		Timeout:       row.Timeout,
		Shell:         row.Shell,
	}
	if row.Description != nil {
		cfg.Describe = *row.Description
	}
	if row.Command != nil {
		cfg.Command = *row.Command
	}
	if row.Args != nil {
		json.Unmarshal([]byte(*row.Args), &cfg.Args)
	}
	if row.URL != nil {
		cfg.Url = *row.URL
	}
	if row.Env != nil {
		json.Unmarshal([]byte(*row.Env), &cfg.Env)
	}
	if row.Dependency != nil {
		cfg.Dependency = *row.Dependency
	}
	if row.Version != nil {
		cfg.Version = *row.Version
	}
	return cfg
}

func mcpClientConfigToRow(config interfaces.MCPClientConfig, now int64) *mcpServiceRow {
	row := &mcpServiceRow{
		ID:            config.ID,
		Name:          config.Name,
		TransportType: string(config.TransportType),
		Timeout:       config.Timeout,
		Shell:         config.Shell,
		IsEnabled:     true,
		CreatedAt:     now,
		UpdatedAt:     now,
	}
	if config.Describe != "" {
		row.Description = &config.Describe
	}
	if config.Command != "" {
		row.Command = &config.Command
	}
	if len(config.Args) > 0 {
		data, _ := json.Marshal(config.Args)
		s := string(data)
		row.Args = &s
	}
	if config.Url != "" {
		row.URL = &config.Url
	}
	if len(config.Env) > 0 {
		data, _ := json.Marshal(config.Env)
		s := string(data)
		row.Env = &s
	}
	if config.Dependency != "" {
		row.Dependency = &config.Dependency
	}
	if config.Version != "" {
		row.Version = &config.Version
	}
	return row
}
