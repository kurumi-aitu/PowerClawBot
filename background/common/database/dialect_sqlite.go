package database

import (
	"fmt"
	"strings"
)

// SQLiteDialect SQLite 方言实现
type SQLiteDialect struct{}

// NewSQLiteDialect 创建 SQLite 方言
func NewSQLiteDialect() *SQLiteDialect {
	return &SQLiteDialect{}
}

// GetName 获取方言名称
func (d *SQLiteDialect) GetName() string {
	return "sqlite"
}

// Quote 对标识符加反引号
func (d *SQLiteDialect) Quote(identifier string) string {
	return "`" + strings.ReplaceAll(identifier, "`", "``") + "`"
}

// PlaceholderStyle 返回占位符风格
func (d *SQLiteDialect) PlaceholderStyle() PlaceholderStyle {
	return QuestionStyle
}

// Placeholder 返回占位符（SQLite 始终为 ?）
func (d *SQLiteDialect) Placeholder(index int) string {
	return "?"
}

// SupportsReturning SQLite 不支持 RETURNING
func (d *SQLiteDialect) SupportsReturning() bool {
	return false
}

// ConvertType 转换通用类型为 SQLite 特定类型
func (d *SQLiteDialect) ConvertType(fieldType string) string {
	switch strings.ToUpper(fieldType) {
	case "BOOLEAN":
		return "INTEGER"
	case "TIMESTAMP", "DATETIME":
		return "TEXT"
	case "JSON", "JSONB":
		return "TEXT"
	case "SERIAL", "BIGSERIAL":
		return "INTEGER"
	default:
		return fieldType
	}
}

// ConvertDefaultValue 转换默认值
func (d *SQLiteDialect) ConvertDefaultValue(value interface{}) string {
	switch v := value.(type) {
	case bool:
		if v {
			return "1"
		}
		return "0"
	case string:
		if v == "TRUE" {
			return "1"
		}
		if v == "FALSE" {
			return "0"
		}
		return "'" + strings.ReplaceAll(v, "'", "''") + "'"
	default:
		return fmt.Sprintf("%v", v)
	}
}

// InsertOrIgnore 生成 INSERT OR IGNORE 语句
func (d *SQLiteDialect) InsertOrIgnore(table string, columns []string) string {
	quotedColumns := make([]string, len(columns))
	for i, col := range columns {
		quotedColumns[i] = d.Quote(col)
	}
	placeholders := make([]string, len(columns))
	for i := range columns {
		placeholders[i] = d.Placeholder(i + 1)
	}
	return fmt.Sprintf("INSERT OR IGNORE INTO %s (%s) VALUES (%s)",
		d.Quote(table),
		strings.Join(quotedColumns, ", "),
		strings.Join(placeholders, ", "))
}
