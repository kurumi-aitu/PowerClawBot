package databaseid

import (
	"power-claw-bot/common/datastructs/tables"
)

// UserTable 用户表配置
var UserTable = tables.NewEntity("users", []tables.DatabaseField{
	{Name: "id", Type: "INTEGER", IsPrimaryKey: true},
	{Name: "username", Type: "TEXT", Nullable: false},
	{Name: "email", Type: "TEXT", Nullable: false},
	{Name: "password", Type: "TEXT", Nullable: false},
	{Name: "role", Type: "TEXT", Nullable: false, DefaultValue: "user"},
	{Name: "created_at", Type: "TIMESTAMP", DefaultValue: "CURRENT_TIMESTAMP"},
	{Name: "updated_at", Type: "TIMESTAMP", DefaultValue: "CURRENT_TIMESTAMP"},
}, "用户表")

