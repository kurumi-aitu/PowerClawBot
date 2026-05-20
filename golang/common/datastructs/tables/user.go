package tables

// User 用户表结构
type User struct {
	// 用户ID
	Id *int `json:"id,omitempty"`
	// 用户名
	Username string `json:"username"`
	// 邮箱
	Email string `json:"email"`
	// 密码
	Password string `json:"password"`
	// 创建时间
	CreatedAt *string `json:"created_at,omitempty"`
	// 更新时间
	UpdatedAt *string `json:"updated_at,omitempty"`
	// 角色
	Role string `json:"role"`
}

// UserTable 用户表配置
var UserTable = NewEntity("users", []DatabaseField{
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
