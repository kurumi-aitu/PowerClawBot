package database

import (
	"fmt"
	"strings"
)

// PostgreSQLDialect PostgreSQL 方言实现
type PostgreSQLDialect struct{}

// NewPostgreSQLDialect 创建 PostgreSQL 方言
func NewPostgreSQLDialect() *PostgreSQLDialect {
	return &PostgreSQLDialect{}
}

// GetName 获取方言名称
func (d *PostgreSQLDialect) GetName() string {
	return "postgresql"
}

// Quote 对标识符加双引号
func (d *PostgreSQLDialect) Quote(identifier string) string {
	return "\"" + strings.ReplaceAll(identifier, "\"", "\"\"") + "\""
}

// PlaceholderStyle 返回占位符风格
func (d *PostgreSQLDialect) PlaceholderStyle() PlaceholderStyle {
	return DollarStyle
}

// Placeholder 返回占位符（PostgreSQL 使用 $1, $2...）
func (d *PostgreSQLDialect) Placeholder(index int) string {
	return fmt.Sprintf("$%d", index)
}

// SupportsReturning PostgreSQL 支持 RETURNING
func (d *PostgreSQLDialect) SupportsReturning() bool {
	return true
}

// ConvertType 转换通用类型为 PostgreSQL 特定类型
func (d *PostgreSQLDialect) ConvertType(fieldType string) string {
	switch strings.ToUpper(fieldType) {
	case "INTEGER PRIMARY KEY AUTOINCREMENT":
		return "SERIAL PRIMARY KEY"
	case "BOOLEAN":
		return "BOOLEAN"
	case "TIMESTAMP", "DATETIME":
		return "TIMESTAMP"
	case "JSON":
		return "JSONB"
	default:
		return fieldType
	}
}

// ConvertDefaultValue 转换默认值
func (d *PostgreSQLDialect) ConvertDefaultValue(value interface{}) string {
	switch v := value.(type) {
	case bool:
		if v {
			return "TRUE"
		}
		return "FALSE"
	case string:
		if v == "1" {
			return "TRUE"
		}
		if v == "0" {
			return "FALSE"
		}
		return "'" + strings.ReplaceAll(v, "'", "''") + "'"
	default:
		return fmt.Sprintf("%v", v)
	}
}

// InsertOrIgnore 生成 INSERT ... ON CONFLICT DO NOTHING 语句
func (d *PostgreSQLDialect) InsertOrIgnore(table string, columns []string) string {
	quotedColumns := make([]string, len(columns))
	for i, col := range columns {
		quotedColumns[i] = d.Quote(col)
	}
	placeholders := make([]string, len(columns))
	for i := range columns {
		placeholders[i] = d.Placeholder(i + 1)
	}
	return fmt.Sprintf("INSERT INTO %s (%s) VALUES (%s) ON CONFLICT DO NOTHING",
		d.Quote(table),
		strings.Join(quotedColumns, ", "),
		strings.Join(placeholders, ", "))
}
