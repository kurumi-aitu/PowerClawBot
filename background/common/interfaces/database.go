package interfaces

import (
	"power-claw-bot/common/datastructs/tables"
)

// IDataBase 数据库接口
type IDataBase interface {
	// RegisterTable 注册数据库表
	RegisterTable(table tables.Entity) error

	// InitDataBase 初始化数据库连接
	InitDataBase() error

	// Query 查询数据库表中的数据
	Query(query tables.QueryBuilder) ([]map[string]interface{}, error)

	// Insert 向数据库表中添加数据
	Insert(entity interface{}, table tables.Entity) (interface{}, error)

	// Delete 删除数据库表中的数据
	Delete(query tables.DeleteBuilder) (int, error)

	// Update 更新数据库表中的数据
	Update(update tables.UpdateBuilder) (int, error)
}
