package config

// RegistrationWhitelist 注册白名单配置
type RegistrationWhitelist struct {
	// Enabled 是否启用白名单
	Enabled bool `json:"enabled"`
	// Entries 白名单条目列表（IP 地址或域名）
	Entries []string `json:"entries"`
}

// DefaultRegistrationWhitelist 默认白名单配置，包含 localhost
func DefaultRegistrationWhitelist() RegistrationWhitelist {
	return RegistrationWhitelist{
		Enabled: true,
		Entries: []string{"localhost", "127.0.0.1", "::1"},
	}
}
