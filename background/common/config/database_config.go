package config

// DatabaseType 数据库类型
type DatabaseType string

const (
	// DatabaseTypeSQLite SQLite 数据库
	DatabaseTypeSQLite DatabaseType = "sqlite"
	// DatabaseTypePostgreSQL PostgreSQL 数据库
	DatabaseTypePostgreSQL DatabaseType = "postgresql"
)

// DatabaseConfig 数据库配置
type DatabaseConfig struct {
	// Type 数据库类型（sqlite / postgresql）
	Type DatabaseType `json:"type"`
	// URL 数据库连接地址（SQLite: 文件路径, PostgreSQL: DSN）
	URL string `json:"url"`
	// MaxOpenConns 最大连接数
	MaxOpenConns int `json:"maxOpenConns,omitempty"`
	// MaxIdleConns 最大空闲连接数
	MaxIdleConns int `json:"maxIdleConns,omitempty"`
	// ConnMaxLifetime 连接最大存活时间（秒）
	ConnMaxLifetime int `json:"connMaxLifetime,omitempty"`
	// AutoMigrate 是否自动迁移建表
	AutoMigrate bool `json:"autoMigrate"`
	// Debug 是否开启 SQL 调试日志
	Debug bool `json:"debug"`
}

// DefaultDatabaseConfig 默认数据库配置（SQLite）
func DefaultDatabaseConfig() DatabaseConfig {
	return DatabaseConfig{
		Type:         DatabaseTypeSQLite,
		URL:          "./data/power-claw.db",
		MaxOpenConns: 25,
		MaxIdleConns: 5,
		AutoMigrate:  true,
		Debug:        false,
	}
}
