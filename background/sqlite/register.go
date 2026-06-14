package sqlite

import (
	"context"
	"fmt"
	"os"
	"path/filepath"

	"github.com/firasdarwish/ore"

	"power-claw-bot/common/database"
	serverids "power-claw-bot/common/serverIds"
)

// Register 将 SQLite 数据库注册到 ore 容器
func Register() {
	ore.RegisterFunc[database.IDatabase](ore.Singleton, func(ctx context.Context) (database.IDatabase, context.Context) {
		cfg := serverids.GetPowerClawConfig()
		dbConfig := cfg.GetDatabaseConfig()

		// 确保数据目录存在
		dbDir := filepath.Dir(dbConfig.URL)
		if dbDir != "." && dbDir != "" {
			if err := os.MkdirAll(dbDir, 0755); err != nil {
				panic(fmt.Sprintf("创建数据库目录失败: %v", err))
			}
		}

		db := NewSQLiteDatabase(dbConfig.URL, dbConfig.Debug)
		if err := db.Init(); err != nil {
			panic("初始化 SQLite 数据库失败: " + err.Error())
		}

		fmt.Printf("[SQLite] 数据库连接成功: %s\n", dbConfig.URL)
		return db, ctx
	})
}
