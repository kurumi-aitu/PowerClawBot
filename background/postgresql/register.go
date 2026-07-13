package postgresql

import (
	"context"
	"fmt"

	"github.com/firasdarwish/ore"

	"power-claw-bot/common/database"
	serverids "power-claw-bot/common/serverIds"
)

// Register 将 PostgreSQL 数据库注册到 ore 容器
func Register() {
	ore.RegisterFunc[database.IDatabase](ore.Singleton, func(ctx context.Context) (database.IDatabase, context.Context) {
		cfg := serverids.GetPowerClawConfig()
		dbConfig := cfg.GetDatabaseConfig()

		db := NewPostgreSQLDatabase(dbConfig.URL, dbConfig.Debug)
		if err := db.Init(dbConfig.MaxOpenConns, dbConfig.MaxIdleConns, dbConfig.ConnMaxLifetime); err != nil {
			panic("初始化 PostgreSQL 数据库失败: " + err.Error())
		}

		fmt.Printf("[PostgreSQL] 数据库连接成功\n")
		return db, ctx
	})
}
