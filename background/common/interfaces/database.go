package interfaces

import "power-claw-bot/common/database"

// IDatabase 数据库接口（基于 sqlx + Squirrel）
// 通过 ore 容器注入，根据配置使用 SQLite 或 PostgreSQL 实现
type IDatabase = database.IDatabase
