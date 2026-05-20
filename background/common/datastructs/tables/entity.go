package tables

import (
	"fmt"
	"strings"
)

// DatabaseField 数据库字段
type DatabaseField struct {
	// 数据库字段名
	Name string `json:"name"`
	// 数据库字段注释
	Comment string `json:"comment,omitempty"`
	// 数据库字段类型
	Type string `json:"type"`
	// 数据库字段是否可为 null
	Nullable *bool `json:"nullable,omitempty"`
	// 数据库字段是否为主键
	IsPrimaryKey bool `json:"isPrimaryKey,omitempty"`
	// 数据库字段默认值
	DefaultValue interface{} `json:"defaultValue,omitempty"`
}

// Entity 数据库配置
type Entity struct {
	// 数据库表名
	Name string `json:"name"`
	// 数据库表字段数组
	Columns []DatabaseField `json:"columns"`
	// 数据库表注释
	Comment string `json:"comment,omitempty"`
}

// NewEntity 创建数据库配置
func NewEntity(name string, columns []DatabaseField, comment string) Entity {
	return Entity{
		Name:    name,
		Columns: columns,
		Comment: comment,
	}
}

// ToCreateTableSQL 生成创建表的 SQL 语句
func (e *Entity) ToCreateTableSQL() string {
	columnDefs := make([]string, len(e.Columns))
	for i, field := range e.Columns {
		def := fmt.Sprintf("%s %s", field.Name, field.Type)

		if field.IsPrimaryKey {
			def += " PRIMARY KEY"
			// 如果是 INTEGER 类型的主键，添加 AUTOINCREMENT
			if strings.ToUpper(field.Type) == "INTEGER" {
				def += " AUTOINCREMENT"
			}
		}

		if field.Nullable != nil && !*field.Nullable {
			def += " NOT NULL"
		}

		if field.DefaultValue != nil {
			switch v := field.DefaultValue.(type) {
			case string:
				if v == "CURRENT_TIMESTAMP" || strings.Contains(v, "(") {
					def += fmt.Sprintf(" DEFAULT %s", v)
				} else {
					def += fmt.Sprintf(" DEFAULT '%s'", v)
				}
			default:
				def += fmt.Sprintf(" DEFAULT %v", v)
			}
		}

		columnDefs[i] = def
	}

	return fmt.Sprintf("CREATE TABLE IF NOT EXISTS %s (\n    %s\n)", e.Name, strings.Join(columnDefs, ",\n    "))
}
