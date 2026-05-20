package databaseid

import (
	"power-claw-bot/common/datastructs/tables"
)

// UserTable 用户表配置
var UserTable = tables.NewEntity("users", []tables.DatabaseField{
	{Name: "id", Type: "INTEGER", IsPrimaryKey: true},
	{Name: "username", Type: "TEXT", Nullable: boolPtr(false)},
	{Name: "email", Type: "TEXT", Nullable: boolPtr(false)},
	{Name: "password", Type: "TEXT", Nullable: boolPtr(false)},
	{Name: "role", Type: "TEXT", Nullable: boolPtr(false), DefaultValue: "user"},
	{Name: "created_at", Type: "TIMESTAMP", DefaultValue: "CURRENT_TIMESTAMP"},
	{Name: "updated_at", Type: "TIMESTAMP", DefaultValue: "CURRENT_TIMESTAMP"},
}, "用户表")

func boolPtr(b bool) *bool {
	return &b
}
