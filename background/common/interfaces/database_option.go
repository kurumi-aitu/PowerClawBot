package interfaces

// IDatabase 数据库接口
type IDatabaseContext interface {
	// Query 执行查询语句，返回结果
	Query(query string) ([]interface{}, error)

	// QueryOne 执行查询语句，返回单条结果
	QueryOne(query string) (interface{}, error)

	// Execute 执行非查询语句，如插入、更新、删除等
	Execute(query string) (int64, error)
}
