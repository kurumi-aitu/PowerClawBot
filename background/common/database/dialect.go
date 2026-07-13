package database

// PlaceholderStyle 占位符风格
type PlaceholderStyle int

const (
	// QuestionStyle 使用 ? 作为占位符（SQLite, MySQL）
	QuestionStyle PlaceholderStyle = iota
	// DollarStyle 使用 $1, $2, ... 作为占位符（PostgreSQL）
	DollarStyle
)

// IDialect 数据库方言接口，处理不同数据库的语法差异
type IDialect interface {
	// GetName 获取方言名称
	GetName() string

	// Quote 对标识符加引号（SQLite: `name`, PostgreSQL: "name"）
	Quote(identifier string) string

	// PlaceholderStyle 返回占位符风格
	PlaceholderStyle() PlaceholderStyle

	// Placeholder 返回第 index 个参数的占位符（SQLite: "?", PostgreSQL: "$1"）
	Placeholder(index int) string

	// SupportsReturning 是否支持 RETURNING 子句
	SupportsReturning() bool

	// ConvertType 转换通用类型为数据库特定类型
	ConvertType(fieldType string) string

	// ConvertDefaultValue 转换默认值
	ConvertDefaultValue(value interface{}) string

	// InsertOrIgnore 生成 INSERT OR IGNORE 语句（SQLite: INSERT OR IGNORE, PostgreSQL: INSERT ... ON CONFLICT DO NOTHING）
	InsertOrIgnore(table string, columns []string) string
}
