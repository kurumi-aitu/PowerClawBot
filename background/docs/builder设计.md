# SQL Builder 设计文档（sqlx + Squirrel 方案）

## 1. 概述

### 1.1 技术选型

采用 **sqlx + Squirrel** 组合方案：

| 库 | 作用 | 版本 |
|---|---|---|
| [sqlx](https://github.com/jmoiron/sqlx) | 数据库执行层，扩展 `database/sql` | v1.4.0 |
| [Squirrel](https://github.com/Masterminds/squirrel) | SQL 构建器，流式 API | v1.5.4 |
| [go-sqlite3](https://github.com/mattn/go-sqlite3) | SQLite 驱动 | v1.14.22 |
| [pq](https://github.com/lib/pq) | PostgreSQL 驱动 | v1.10.9 |

### 1.2 架构设计

```
┌─────────────────────────────────────────────────────────────┐
│                      业务层代码                               │
│  user, err := userService.GetUser(ctx, "user-123")          │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Repository 层                             │
│  IUserRepository / ITaskRepository / IAgentRepository       │
│  - 定义数据访问接口                                           │
│  - 封装 SQL 查询逻辑                                         │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                 SQL Builder 层（Squirrel）                    │
│  squirrel.Select("*").From("users").Where(...)              │
│  - 流式 API 构建 SQL                                         │
│  - 自动参数化查询（防 SQL 注入）                               │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    执行层（sqlx）                             │
│  db.SelectContext(ctx, &users, sql, args...)                │
│  - 执行 SQL 并映射结果到结构体                                │
│  - 支持事务、批量操作                                         │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Dialect 方言层                             │
│  SQLiteDialect / PostgreSQLDialect (实现 IDialect)           │
│  - 处理占位符差异 (? vs $1)                                  │
│  - 处理语法差异                                               │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    数据库驱动层                               │
│  database/sql + go-sqlite3 / lib/pq                         │
└─────────────────────────────────────────────────────────────┘
```

### 1.3 核心优势

| 特性 | 说明 |
|------|------|
| **安全性** | Squirrel 自动参数化查询，防止 SQL 注入 |
| **轻量级** | 不引入重型 ORM，保持代码简洁 |
| **灵活性** | 保持 SQL 控制权，便于优化 |
| **类型安全** | sqlx StructScan 自动映射到结构体 |
| **社区支持** | 两个库都有活跃社区，文档完善 |

---

## 2. 模块结构

```
background/
├── common/
│   └── database/
│       ├── interface.go         # IDatabase 接口定义
│       ├── dialect.go           # IDialect 方言接口
│       ├── dialect_sqlite.go    # SQLiteDialect 实现
│       ├── dialect_postgresql.go # PostgreSQLDialect 实现
│       ├── builder.go           # Builder (Squirrel 封装)
│       └── repository.go        # IRepository 基础接口
├── sqlite/
│   ├── go.mod
│   ├── driver.go                # SQLiteDatabase 实现 IDatabase
│   └── register.go              # 注册到 ore 容器
└── postgresql/
    ├── go.mod
    ├── driver.go                # PostgreSQLDatabase 实现 IDatabase
    └── register.go              # 注册到 ore 容器
```

---

## 3. 接口设计

### 3.1 数据库接口

**文件**: `common/database/interface.go`

```go
package database

import (
    "context"
    "database/sql"

    "github.com/jmoiron/sqlx"
)

// IDatabase 数据库接口
// 封装 sqlx.DB，提供统一的数据库操作接口
type IDatabase interface {
    // GetDB 获取 sqlx.DB 实例
    GetDB() *sqlx.DB

    // GetDialect 获取数据库方言
    GetDialect() IDialect

    // Close 关闭数据库连接
    Close() error

    // Ping 检查数据库连接
    Ping(ctx context.Context) error

    // BeginTx 开始事务
    BeginTx(ctx context.Context, opts *sql.TxOptions) (*sqlx.Tx, error)

    // ExecContext 执行 SQL（INSERT/UPDATE/DELETE）
    ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error)

    // QueryContext 查询多条记录
    QueryContext(ctx context.Context, query string, args ...interface{}) (*sql.Rows, error)

    // QueryRowContext 查询单条记录
    QueryRowContext(ctx context.Context, query string, args ...interface{}) *sql.Row

    // SelectContext 查询并映射到切片
    SelectContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error

    // GetContext 查询并映射到单个结构体
    GetContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error

    // NamedExecContext 执行命名参数 SQL
    NamedExecContext(ctx context.Context, query string, arg interface{}) (sql.Result, error)

    // PreparexContext 预编译 SQL
    PreparexContext(ctx context.Context, query string) (*sqlx.Stmt, error)
}

// ITransaction 事务接口
type ITransaction interface {
    // Commit 提交事务
    Commit() error

    // Rollback 回滚事务
    Rollback() error

    // ExecContext 在事务中执行 SQL
    ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error)

    // SelectContext 在事务中查询并映射到切片
    SelectContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error

    // GetContext 在事务中查询并映射到单个结构体
    GetContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error
}
```

### 3.2 方言接口

**文件**: `common/database/dialect.go`

```go
package database

// IDialect 数据库方言接口
// 处理不同数据库的语法差异
type IDialect interface {
    // GetName 获取方言名称
    GetName() string

    // Quote 对标识符加引号
    // SQLite: `name`
    // PostgreSQL: "name"
    Quote(identifier string) string

    // Placeholder 返回参数占位符风格
    // SQLite: QuestionStyle (?)
    // PostgreSQL: DollarStyle ($1, $2, ...)
    PlaceholderStyle() PlaceholderStyle

    // Placeholder 返回第 index 个参数的占位符
    // SQLite: "?"
    // PostgreSQL: "$1", "$2", ...
    Placeholder(index int) string

    // SupportsReturning 是否支持 RETURNING 子句
    SupportsReturning() bool

    // ConvertType 转换通用类型为数据库特定类型
    // 例如: "BOOLEAN" -> SQLite: "INTEGER", PostgreSQL: "BOOLEAN"
    ConvertType(fieldType string) string

    // ConvertDefaultValue 转换默认值
    // 例如: true -> SQLite: "1", PostgreSQL: "TRUE"
    ConvertDefaultValue(value interface{}) string
}

// PlaceholderStyle 占位符风格
type PlaceholderStyle int

const (
    // QuestionStyle 使用 ? 作为占位符（SQLite, MySQL）
    QuestionStyle PlaceholderStyle = iota
    // DollarStyle 使用 $1, $2, ... 作为占位符（PostgreSQL）
    DollarStyle
)
```

### 3.3 方言实现

**文件**: `common/database/dialect_sqlite.go`

```go
package database

import (
    "fmt"
    "strings"
)

// SQLiteDialect SQLite 方言
type SQLiteDialect struct{}

// NewSQLiteDialect 创建 SQLite 方言
func NewSQLiteDialect() *SQLiteDialect {
    return &SQLiteDialect{}
}

// GetName 获取方言名称
func (d *SQLiteDialect) GetName() string {
    return "sqlite"
}

// Quote 对标识符加引号
func (d *SQLiteDialect) Quote(identifier string) string {
    return "`" + strings.ReplaceAll(identifier, "`", "``") + "`"
}

// PlaceholderStyle 返回占位符风格
func (d *SQLiteDialect) PlaceholderStyle() PlaceholderStyle {
    return QuestionStyle
}

// Placeholder 返回占位符
func (d *SQLiteDialect) Placeholder(index int) string {
    return "?"
}

// SupportsReturning 是否支持 RETURNING
func (d *SQLiteDialect) SupportsReturning() bool {
    return false
}

// ConvertType 转换类型
func (d *SQLiteDialect) ConvertType(fieldType string) string {
    switch strings.ToUpper(fieldType) {
    case "BOOLEAN":
        return "INTEGER"
    case "TIMESTAMP", "DATETIME":
        return "TEXT"
    case "JSON", "JSONB":
        return "TEXT"
    case "SERIAL", "BIGSERIAL":
        return "INTEGER"
    default:
        return fieldType
    }
}

// ConvertDefaultValue 转换默认值
func (d *SQLiteDialect) ConvertDefaultValue(value interface{}) string {
    switch v := value.(type) {
    case bool:
        if v {
            return "1"
        }
        return "0"
    case string:
        if v == "TRUE" {
            return "1"
        }
        if v == "FALSE" {
            return "0"
        }
        return "'" + strings.ReplaceAll(v, "'", "''") + "'"
    default:
        return fmt.Sprintf("%v", v)
    }
}
```

**文件**: `common/database/dialect_postgresql.go`

```go
package database

import (
    "fmt"
    "strings"
)

// PostgreSQLDialect PostgreSQL 方言
type PostgreSQLDialect struct{}

// NewPostgreSQLDialect 创建 PostgreSQL 方言
func NewPostgreSQLDialect() *PostgreSQLDialect {
    return &PostgreSQLDialect{}
}

// GetName 获取方言名称
func (d *PostgreSQLDialect) GetName() string {
    return "postgresql"
}

// Quote 对标识符加引号
func (d *PostgreSQLDialect) Quote(identifier string) string {
    return "\"" + strings.ReplaceAll(identifier, "\"", "\"\"") + "\""
}

// PlaceholderStyle 返回占位符风格
func (d *PostgreSQLDialect) PlaceholderStyle() PlaceholderStyle {
    return DollarStyle
}

// Placeholder 返回占位符
func (d *PostgreSQLDialect) Placeholder(index int) string {
    return fmt.Sprintf("$%d", index)
}

// SupportsReturning 是否支持 RETURNING
func (d *PostgreSQLDialect) SupportsReturning() bool {
    return true
}

// ConvertType 转换类型
func (d *PostgreSQLDialect) ConvertType(fieldType string) string {
    switch strings.ToUpper(fieldType) {
    case "INTEGER PRIMARY KEY AUTOINCREMENT":
        return "SERIAL PRIMARY KEY"
    case "BOOLEAN":
        return "BOOLEAN"
    case "TIMESTAMP", "DATETIME":
        return "TIMESTAMP"
    case "JSON":
        return "JSONB"
    default:
        return fieldType
    }
}

// ConvertDefaultValue 转换默认值
func (d *PostgreSQLDialect) ConvertDefaultValue(value interface{}) string {
    switch v := value.(type) {
    case bool:
        if v {
            return "TRUE"
        }
        return "FALSE"
    case string:
        if v == "1" {
            return "TRUE"
        }
        if v == "0" {
            return "FALSE"
        }
        return "'" + strings.ReplaceAll(v, "'", "''") + "'"
    default:
        return fmt.Sprintf("%v", v)
    }
}
```

### 3.4 Builder 封装

**文件**: `common/database/builder.go`

```go
package database

import (
    sq "github.com/Masterminds/squirrel"
)

// Builder SQL 构建器
// 封装 Squirrel，提供统一的构建接口
type Builder struct {
    dialect IDialect
}

// NewBuilder 创建 Builder
func NewBuilder(dialect IDialect) *Builder {
    return &Builder{dialect: dialect}
}

// Select 创建 SELECT 查询构建器
func (b *Builder) Select(columns ...string) sq.SelectBuilder {
    return sq.Select(columns...)
}

// Insert 创建 INSERT 构建器
func (b *Builder) Insert(into string) sq.InsertBuilder {
    return sq.Insert(into)
}

// Update 创建 UPDATE 构建器
func (b *Builder) Update(table string) sq.UpdateBuilder {
    return sq.Update(table)
}

// Delete 创建 DELETE 构建器
func (b *Builder) Delete(from string) sq.DeleteBuilder {
    return sq.Delete(from)
}

// Eq 创建等于条件
func (b *Builder) Eq(args map[string]interface{}) sq.Eq {
    return sq.Eq(args)
}

// Neq 创建不等于条件
func (b *Builder) Neq(args map[string]interface{}) sq.NotEq {
    return sq.NotEq(args)
}

// Gt 创建大于条件
func (b *Builder) Gt(args map[string]interface{}) sq.Gt {
    return sq.Gt(args)
}

// Gte 创建大于等于条件
func (b *Builder) Gte(args map[string]interface{}) sq.GtOrEq {
    return sq.GtOrEq(args)
}

// Lt 创建小于条件
func (b *Builder) Lt(args map[string]interface{}) sq.Lt {
    return sq.Lt(args)
}

// Lte 创建小于等于条件
func (b *Builder) Lte(args map[string]interface{}) sq.LtOrEq {
    return sq.LtOrEq(args)
}

// Like 创建 LIKE 条件
func (b *Builder) Like(args map[string]interface{}) sq.Like {
    return sq.Like(args)
}

// NotLike 创建 NOT LIKE 条件
func (b *Builder) NotLike(args map[string]interface{}) sq.NotLike {
    return sq.NotLike(args)
}

// In 创建 IN 条件
func (b *Builder) In(col string, values ...interface{}) sq.Eq {
    return sq.Eq{col: values}
}

// NotIn 创建 NOT IN 条件
func (b *Builder) NotIn(col string, values ...interface{}) sq.NotEq {
    return sq.NotEq{col: values}
}

// IsNull 创建 IS NULL 条件
func (b *Builder) IsNull(col string) sq.Eq {
    return sq.Eq{col: nil}
}

// IsNotNull 创建 IS NOT NULL 条件
func (b *Builder) IsNotNull(col string) sq.NotEq {
    return sq.NotEq{col: nil}
}

// And 创建 AND 条件组
func (b *Builder) And(preds ...sq.Sqlizer) sq.And {
    return sq.And(preds)
}

// Or 创建 OR 条件组
func (b *Builder) Or(preds ...sq.Sqlizer) sq.Or {
    return sq.Or(preds)
}

// PlaceholderFormat 设置占位符格式
// SQLite: sq.Question
// PostgreSQL: sq.Dollar
func (b *Builder) PlaceholderFormat() sq.PlaceholderFormat {
    switch b.dialect.PlaceholderStyle() {
    case DollarStyle:
        return sq.Dollar
    default:
        return sq.Question
    }
}

// SelectBuilder SELECT 查询构建器
type SelectBuilder struct {
    builder sq.SelectBuilder
    dialect IDialect
}

// NewSelectBuilder 创建 SELECT 构建器
func (b *Builder) NewSelectBuilder(columns ...string) *SelectBuilder {
    return &SelectBuilder{
        builder: sq.Select(columns...).PlaceholderFormat(b.PlaceholderFormat()),
        dialect: b.dialect,
    }
}

// From 设置 FROM 表
func (sb *SelectBuilder) From(from string) *SelectBuilder {
    sb.builder = sb.builder.From(sb.dialect.Quote(from))
    return sb
}

// Join 设置 JOIN
func (sb *SelectBuilder) Join(join string) *SelectBuilder {
    sb.builder = sb.builder.Join(join)
    return sb
}

// LeftJoin 设置 LEFT JOIN
func (sb *SelectBuilder) LeftJoin(join string) *SelectBuilder {
    sb.builder = sb.builder.LeftJoin(join)
    return sb
}

// RightJoin 设置 RIGHT JOIN
func (sb *SelectBuilder) RightJoin(join string) *SelectBuilder {
    sb.builder = sb.builder.RightJoin(join)
    return sb
}

// Where 设置 WHERE 条件
func (sb *SelectBuilder) Where(pred sq.Sqlizer) *SelectBuilder {
    sb.builder = sb.builder.Where(pred)
    return sb
}

// And 设置 AND 条件
func (sb *SelectBuilder) And(preds ...sq.Sqlizer) *SelectBuilder {
    sb.builder = sb.builder.Where(sq.And(preds))
    return sb
}

// Or 设置 OR 条件
func (sb *SelectBuilder) Or(preds ...sq.Sqlizer) *SelectBuilder {
    sb.builder = sb.builder.Where(sq.Or(preds))
    return sb
}

// GroupBy 设置 GROUP BY
func (sb *SelectBuilder) GroupBy(groupBy ...string) *SelectBuilder {
    sb.builder = sb.builder.GroupBy(groupBy...)
    return sb
}

// Having 设置 HAVING
func (sb *SelectBuilder) Having(having string) *SelectBuilder {
    sb.builder = sb.builder.Having(having)
    return sb
}

// OrderBy 设置 ORDER BY
func (sb *SelectBuilder) OrderBy(orderBy ...string) *SelectBuilder {
    sb.builder = sb.builder.OrderBy(orderBy...)
    return sb
}

// Limit 设置 LIMIT
func (sb *SelectBuilder) Limit(limit uint64) *SelectBuilder {
    sb.builder = sb.builder.Limit(limit)
    return sb
}

// Offset 设置 OFFSET
func (sb *SelectBuilder) Offset(offset uint64) *SelectBuilder {
    sb.builder = sb.builder.Offset(offset)
    return sb
}

// Distinct 设置 DISTINCT
func (sb *SelectBuilder) Distinct() *SelectBuilder {
    sb.builder = sb.builder.Distinct()
    return sb
}

// Columns 添加列
func (sb *SelectBuilder) Columns(columns ...string) *SelectBuilder {
    sb.builder = sb.builder.Columns(columns...)
    return sb
}

// ToSql 生成 SQL 和参数
func (sb *SelectBuilder) ToSql() (string, []interface{}, error) {
    return sb.builder.ToSql()
}

// String 返回 SQL 字符串（调试用）
func (sb *SelectBuilder) String() string {
    sql, args, err := sb.ToSql()
    if err != nil {
        return "ERROR: " + err.Error()
    }
    return fmt.Sprintf("SQL: %s\nArgs: %v", sql, args)
}
```

---

## 4. Repository 模式

### 4.1 基础 Repository

**文件**: `common/database/repository.go`

```go
package database

import (
    "context"

    "github.com/jmoiron/sqlx"
)

// IRepository 基础 Repository 接口
type IRepository interface {
    // GetDB 获取数据库连接
    GetDB() *sqlx.DB

    // GetDialect 获取方言
    GetDialect() IDialect

    // GetBuilder 获取 SQL 构建器
    GetBuilder() *Builder

    // WithTransaction 在事务中执行操作
    WithTransaction(ctx context.Context, fn func(tx *sqlx.Tx) error) error
}

// BaseRepository 基础 Repository 实现
type BaseRepository struct {
    db      *sqlx.DB
    dialect IDialect
    builder *Builder
}

// NewBaseRepository 创建基础 Repository
func NewBaseRepository(db *sqlx.DB, dialect IDialect) *BaseRepository {
    return &BaseRepository{
        db:      db,
        dialect: dialect,
        builder: NewBuilder(dialect),
    }
}

// GetDB 获取数据库连接
func (r *BaseRepository) GetDB() *sqlx.DB {
    return r.db
}

// GetDialect 获取方言
func (r *BaseRepository) GetDialect() IDialect {
    return r.dialect
}

// GetBuilder 获取 SQL 构建器
func (r *BaseRepository) GetBuilder() *Builder {
    return r.builder
}

// WithTransaction 在事务中执行操作
func (r *BaseRepository) WithTransaction(ctx context.Context, fn func(tx *sqlx.Tx) error) error {
    tx, err := r.db.BeginTxx(ctx, nil)
    if err != nil {
        return err
    }

    defer func() {
        if p := recover(); p != nil {
            tx.Rollback()
            panic(p)
        }
    }()

    if err := fn(tx); err != nil {
        tx.Rollback()
        return err
    }

    return tx.Commit()
}
```

### 4.2 用户 Repository

**示例**: `gateway/repositories/user_repository.go`

```go
package repositories

import (
    "context"
    "fmt"
    "time"

    sq "github.com/Masterminds/squirrel"
    "github.com/jmoiron/sqlx"
    "github.com/google/uuid"

    "power-claw-bot/common/database"
)

// User 用户模型
type User struct {
    ID           string  `db:"id"`
    Username     string  `db:"username"`
    PasswordHash string  `db:"password_hash"`
    Role         string  `db:"role"`
    TenantID     *string `db:"tenant_id"`
    Agent        *string `db:"agent"`
    AgentType    *string `db:"agent_type"`
    IsEnabled    bool    `db:"is_enabled"`
    LastLoginAt  *int64  `db:"last_login_at"`
    CreatedAt    int64   `db:"created_at"`
    UpdatedAt    int64   `db:"updated_at"`
}

// UserFilter 用户查询过滤器
type UserFilter struct {
    Role      *string
    IsEnabled *bool
    Keyword   *string
    Page      int
    PageSize  int
}

// IUserRepository 用户 Repository 接口
type IUserRepository interface {
    // GetByID 根据 ID 获取用户
    GetByID(ctx context.Context, id string) (*User, error)

    // GetByUsername 根据用户名获取用户
    GetByUsername(ctx context.Context, username string) (*User, error)

    // Create 创建用户
    Create(ctx context.Context, user *User) error

    // Update 更新用户
    Update(ctx context.Context, user *User) error

    // Delete 删除用户
    Delete(ctx context.Context, id string) error

    // List 查询用户列表
    List(ctx context.Context, filter UserFilter) ([]*User, int, error)

    // ExistsByUsername 检查用户名是否存在
    ExistsByUsername(ctx context.Context, username string) (bool, error)

    // UpdatePassword 更新密码
    UpdatePassword(ctx context.Context, id string, passwordHash string) error

    // UpdateLastLogin 更新最后登录时间
    UpdateLastLogin(ctx context.Context, id string) error
}

// userRepository 用户 Repository 实现
type userRepository struct {
    database.BaseRepository
}

// NewUserRepository 创建用户 Repository
func NewUserRepository(db *sqlx.DB, dialect database.IDialect) IUserRepository {
    return &userRepository{
        BaseRepository: *database.NewBaseRepository(db, dialect),
    }
}

// GetByID 根据 ID 获取用户
func (r *userRepository) GetByID(ctx context.Context, id string) (*User, error) {
    builder := r.GetBuilder()

    query := builder.NewSelectBuilder("*").
        From("users").
        Where(builder.Eq{"id": id})

    sql, args, err := query.ToSql()
    if err != nil {
        return nil, fmt.Errorf("构建查询失败: %w", err)
    }

    var user User
    if err := r.GetDB().GetContext(ctx, &user, sql, args...); err != nil {
        return nil, fmt.Errorf("查询用户失败: %w", err)
    }

    return &user, nil
}

// GetByUsername 根据用户名获取用户
func (r *userRepository) GetByUsername(ctx context.Context, username string) (*User, error) {
    builder := r.GetBuilder()

    query := builder.NewSelectBuilder("*").
        From("users").
        Where(builder.Eq{"username": username})

    sql, args, err := query.ToSql()
    if err != nil {
        return nil, fmt.Errorf("构建查询失败: %w", err)
    }

    var user User
    if err := r.GetDB().GetContext(ctx, &user, sql, args...); err != nil {
        return nil, fmt.Errorf("查询用户失败: %w", err)
    }

    return &user, nil
}

// Create 创建用户
func (r *userRepository) Create(ctx context.Context, user *User) error {
    builder := r.GetBuilder()

    // 设置默认值
    if user.ID == "" {
        user.ID = uuid.New().String()
    }
    now := time.Now().UnixMilli()
    user.CreatedAt = now
    user.UpdatedAt = now

    query := builder.Insert("users").
        Columns("id", "username", "password_hash", "role", "tenant_id", "agent", "agent_type", "is_enabled", "created_at", "updated_at").
        Values(user.ID, user.Username, user.PasswordHash, user.Role, user.TenantID, user.Agent, user.AgentType, user.IsEnabled, user.CreatedAt, user.UpdatedAt)

    sql, args, err := query.ToSql()
    if err != nil {
        return fmt.Errorf("构建插入语句失败: %w", err)
    }

    _, err = r.GetDB().ExecContext(ctx, sql, args...)
    if err != nil {
        return fmt.Errorf("插入用户失败: %w", err)
    }

    return nil
}

// Update 更新用户
func (r *userRepository) Update(ctx context.Context, user *User) error {
    builder := r.GetBuilder()

    user.UpdatedAt = time.Now().UnixMilli()

    query := builder.Update("users").
        Set("username", user.Username).
        Set("role", user.Role).
        Set("tenant_id", user.TenantID).
        Set("agent", user.Agent).
        Set("agent_type", user.AgentType).
        Set("is_enabled", user.IsEnabled).
        Set("updated_at", user.UpdatedAt).
        Where(builder.Eq{"id": user.ID})

    sql, args, err := query.ToSql()
    if err != nil {
        return fmt.Errorf("构建更新语句失败: %w", err)
    }

    result, err := r.GetDB().ExecContext(ctx, sql, args...)
    if err != nil {
        return fmt.Errorf("更新用户失败: %w", err)
    }

    affected, _ := result.RowsAffected()
    if affected == 0 {
        return fmt.Errorf("用户不存在: %s", user.ID)
    }

    return nil
}

// Delete 删除用户
func (r *userRepository) Delete(ctx context.Context, id string) error {
    builder := r.GetBuilder()

    query := builder.Delete("users").
        Where(builder.Eq{"id": id})

    sql, args, err := query.ToSql()
    if err != nil {
        return fmt.Errorf("构建删除语句失败: %w", err)
    }

    result, err := r.GetDB().ExecContext(ctx, sql, args...)
    if err != nil {
        return fmt.Errorf("删除用户失败: %w", err)
    }

    affected, _ := result.RowsAffected()
    if affected == 0 {
        return fmt.Errorf("用户不存在: %s", id)
    }

    return nil
}

// List 查询用户列表
func (r *userRepository) List(ctx context.Context, filter UserFilter) ([]*User, int, error) {
    builder := r.GetBuilder()

    // 构建查询
    query := builder.NewSelectBuilder("*").From("users")

    // 添加过滤条件
    if filter.Role != nil {
        query = query.Where(builder.Eq{"role": *filter.Role})
    }
    if filter.IsEnabled != nil {
        query = query.Where(builder.Eq{"is_enabled": *filter.IsEnabled})
    }
    if filter.Keyword != nil {
        keyword := "%" + *filter.Keyword + "%"
        query = query.Where(builder.Or(
            builder.Like{"username": keyword},
            builder.Like{"role": keyword},
        ))
    }

    // 查询总数
    countQuery := builder.NewSelectBuilder("COUNT(*)").From("users")
    // ... 添加相同的过滤条件 ...

    countSQL, countArgs, err := countQuery.ToSql()
    if err != nil {
        return nil, 0, fmt.Errorf("构建计数查询失败: %w", err)
    }

    var total int
    if err := r.GetDB().GetContext(ctx, &total, countSQL, countArgs...); err != nil {
        return nil, 0, fmt.Errorf("查询总数失败: %w", err)
    }

    // 分页查询
    if filter.Page > 0 && filter.PageSize > 0 {
        offset := uint64((filter.Page - 1) * filter.PageSize)
        query = query.Limit(uint64(filter.PageSize)).Offset(offset)
    }

    query = query.OrderBy("created_at DESC")

    sql, args, err := query.ToSql()
    if err != nil {
        return nil, 0, fmt.Errorf("构建查询失败: %w", err)
    }

    var users []*User
    if err := r.GetDB().SelectContext(ctx, &users, sql, args...); err != nil {
        return nil, 0, fmt.Errorf("查询用户列表失败: %w", err)
    }

    return users, total, nil
}

// ExistsByUsername 检查用户名是否存在
func (r *userRepository) ExistsByUsername(ctx context.Context, username string) (bool, error) {
    builder := r.GetBuilder()

    query := builder.NewSelectBuilder("COUNT(*)").
        From("users").
        Where(builder.Eq{"username": username})

    sql, args, err := query.ToSql()
    if err != nil {
        return false, fmt.Errorf("构建查询失败: %w", err)
    }

    var count int
    if err := r.GetDB().GetContext(ctx, &count, sql, args...); err != nil {
        return false, fmt.Errorf("查询失败: %w", err)
    }

    return count > 0, nil
}

// UpdatePassword 更新密码
func (r *userRepository) UpdatePassword(ctx context.Context, id string, passwordHash string) error {
    builder := r.GetBuilder()

    query := builder.Update("users").
        Set("password_hash", passwordHash).
        Set("updated_at", time.Now().UnixMilli()).
        Where(builder.Eq{"id": id})

    sql, args, err := query.ToSql()
    if err != nil {
        return fmt.Errorf("构建更新语句失败: %w", err)
    }

    _, err = r.GetDB().ExecContext(ctx, sql, args...)
    if err != nil {
        return fmt.Errorf("更新密码失败: %w", err)
    }

    return nil
}

// UpdateLastLogin 更新最后登录时间
func (r *userRepository) UpdateLastLogin(ctx context.Context, id string) error {
    builder := r.GetBuilder()

    query := builder.Update("users").
        Set("last_login_at", time.Now().UnixMilli()).
        Where(builder.Eq{"id": id})

    sql, args, err := query.ToSql()
    if err != nil {
        return fmt.Errorf("构建更新语句失败: %w", err)
    }

    _, err = r.GetDB().ExecContext(ctx, sql, args...)
    if err != nil {
        return fmt.Errorf("更新登录时间失败: %w", err)
    }

    return nil
}
```

---

## 5. 数据库驱动实现

### 5.1 SQLite 驱动

**文件**: `sqlite/driver.go`

```go
package sqlite

import (
    "context"
    "database/sql"
    "fmt"

    "github.com/jmoiron/sqlx"
    _ "github.com/mattn/go-sqlite3"

    "power-claw-bot/common/database"
)

// SQLiteDatabase SQLite 数据库实现
type SQLiteDatabase struct {
    db      *sqlx.DB
    dialect *database.SQLiteDialect
    dbPath  string
    debug   bool
}

// NewSQLiteDatabase 创建 SQLite 数据库实例
func NewSQLiteDatabase(dbPath string, debug bool) *SQLiteDatabase {
    return &SQLiteDatabase{
        dialect: database.NewSQLiteDialect(),
        dbPath:  dbPath,
        debug:   debug,
    }
}

// Init 初始化数据库连接
func (s *SQLiteDatabase) Init() error {
    var err error

    // 连接 SQLite 数据库
    // 启用 WAL 模式提升并发性能
    dsn := fmt.Sprintf("%s?_journal_mode=WAL&_busy_timeout=5000", s.dbPath)
    s.db, err = sqlx.Open("sqlite3", dsn)
    if err != nil {
        return fmt.Errorf("打开 SQLite 数据库失败: %w", err)
    }

    // 测试连接
    if err := s.db.Ping(); err != nil {
        return fmt.Errorf("连接 SQLite 数据库失败: %w", err)
    }

    // SQLite 单文件，限制并发
    s.db.SetMaxOpenConns(1)
    s.db.SetMaxIdleConns(1)

    return nil
}

// GetDB 获取 sqlx.DB 实例
func (s *SQLiteDatabase) GetDB() *sqlx.DB {
    return s.db
}

// GetDialect 获取方言
func (s *SQLiteDatabase) GetDialect() database.IDialect {
    return s.dialect
}

// Close 关闭数据库连接
func (s *SQLiteDatabase) Close() error {
    if s.db != nil {
        return s.db.Close()
    }
    return nil
}

// Ping 检查数据库连接
func (s *SQLiteDatabase) Ping(ctx context.Context) error {
    if s.db == nil {
        return fmt.Errorf("数据库未初始化")
    }
    return s.db.PingContext(ctx)
}

// BeginTx 开始事务
func (s *SQLiteDatabase) BeginTx(ctx context.Context, opts *sql.TxOptions) (*sqlx.Tx, error) {
    return s.db.BeginTxx(ctx, opts)
}

// ExecContext 执行 SQL
func (s *SQLiteDatabase) ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error) {
    if s.debug {
        fmt.Printf("[SQLite] Exec: %s\nArgs: %v\n", query, args)
    }
    return s.db.ExecContext(ctx, query, args...)
}

// QueryContext 查询多条记录
func (s *SQLiteDatabase) QueryContext(ctx context.Context, query string, args ...interface{}) (*sql.Rows, error) {
    if s.debug {
        fmt.Printf("[SQLite] Query: %s\nArgs: %v\n", query, args)
    }
    return s.db.QueryContext(ctx, query, args...)
}

// QueryRowContext 查询单条记录
func (s *SQLiteDatabase) QueryRowContext(ctx context.Context, query string, args ...interface{}) *sql.Row {
    if s.debug {
        fmt.Printf("[SQLite] QueryRow: %s\nArgs: %v\n", query, args)
    }
    return s.db.QueryRowContext(ctx, query, args...)
}

// SelectContext 查询并映射到切片
func (s *SQLiteDatabase) SelectContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error {
    if s.debug {
        fmt.Printf("[SQLite] Select: %s\nArgs: %v\n", query, args)
    }
    return s.db.SelectContext(ctx, dest, query, args...)
}

// GetContext 查询并映射到单个结构体
func (s *SQLiteDatabase) GetContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error {
    if s.debug {
        fmt.Printf("[SQLite] Get: %s\nArgs: %v\n", query, args)
    }
    return s.db.GetContext(ctx, dest, query, args...)
}

// NamedExecContext 执行命名参数 SQL
func (s *SQLiteDatabase) NamedExecContext(ctx context.Context, query string, arg interface{}) (sql.Result, error) {
    if s.debug {
        fmt.Printf("[SQLite] NamedExec: %s\nArg: %v\n", query, arg)
    }
    return s.db.NamedExecContext(ctx, query, arg)
}

// PreparexContext 预编译 SQL
func (s *SQLiteDatabase) PreparexContext(ctx context.Context, query string) (*sqlx.Stmt, error) {
    if s.debug {
        fmt.Printf("[SQLite] Prepare: %s\n", query)
    }
    return s.db.PreparexContext(ctx, query)
}
```

**文件**: `sqlite/register.go`

```go
package sqlite

import (
    "context"

    "github.com/firasdarwish/ore"

    "power-claw-bot/common/database"
    "power-claw-bot/common/interfaces"
    serverids "power-claw-bot/common/serverIds"
)

// Register 将 SQLite 数据库注册到 ore 容器
func Register() {
    ore.RegisterFunc[database.IDatabase](ore.Singleton, func(ctx context.Context) (database.IDatabase, context.Context) {
        // 获取配置
        cfg := serverids.GetPowerClawConfig()
        dbConfig := cfg.GetDatabaseConfig()

        // 创建 SQLite 实例
        db := NewSQLiteDatabase(dbConfig.URL, dbConfig.Debug)

        // 初始化数据库
        if err := db.Init(); err != nil {
            panic("初始化 SQLite 数据库失败: " + err.Error())
        }

        return db, ctx
    })
}
```

### 5.2 PostgreSQL 驱动

**文件**: `postgresql/driver.go`

```go
package postgresql

import (
    "context"
    "database/sql"
    "fmt"

    "github.com/jmoiron/sqlx"
    _ "github.com/lib/pq"

    "power-claw-bot/common/database"
)

// PostgreSQLDatabase PostgreSQL 数据库实现
type PostgreSQLDatabase struct {
    db      *sqlx.DB
    dialect *database.PostgreSQLDialect
    connStr string
    debug   bool
}

// NewPostgreSQLDatabase 创建 PostgreSQL 数据库实例
func NewPostgreSQLDatabase(connStr string, debug bool) *PostgreSQLDatabase {
    return &PostgreSQLDatabase{
        dialect: database.NewPostgreSQLDialect(),
        connStr: connStr,
        debug:   debug,
    }
}

// Init 初始化数据库连接
func (p *PostgreSQLDatabase) Init() error {
    var err error

    // 连接 PostgreSQL 数据库
    p.db, err = sqlx.Open("postgres", p.connStr)
    if err != nil {
        return fmt.Errorf("打开 PostgreSQL 数据库失败: %w", err)
    }

    // 设置连接池参数
    p.db.SetMaxOpenConns(25)
    p.db.SetMaxIdleConns(5)
    // p.db.SetConnMaxLifetime(5 * time.Minute)

    // 测试连接
    if err := p.db.Ping(); err != nil {
        return fmt.Errorf("连接 PostgreSQL 数据库失败: %w", err)
    }

    return nil
}

// GetDB 获取 sqlx.DB 实例
func (p *PostgreSQLDatabase) GetDB() *sqlx.DB {
    return p.db
}

// GetDialect 获取方言
func (p *PostgreSQLDatabase) GetDialect() database.IDialect {
    return p.dialect
}

// Close 关闭数据库连接
func (p *PostgreSQLDatabase) Close() error {
    if p.db != nil {
        return p.db.Close()
    }
    return nil
}

// Ping 检查数据库连接
func (p *PostgreSQLDatabase) Ping(ctx context.Context) error {
    if p.db == nil {
        return fmt.Errorf("数据库未初始化")
    }
    return p.db.PingContext(ctx)
}

// BeginTx 开始事务
func (p *PostgreSQLDatabase) BeginTx(ctx context.Context, opts *sql.TxOptions) (*sqlx.Tx, error) {
    return p.db.BeginTxx(ctx, opts)
}

// ExecContext 执行 SQL
func (p *PostgreSQLDatabase) ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error) {
    if p.debug {
        fmt.Printf("[PostgreSQL] Exec: %s\nArgs: %v\n", query, args)
    }
    return p.db.ExecContext(ctx, query, args...)
}

// QueryContext 查询多条记录
func (p *PostgreSQLDatabase) QueryContext(ctx context.Context, query string, args ...interface{}) (*sql.Rows, error) {
    if p.debug {
        fmt.Printf("[PostgreSQL] Query: %s\nArgs: %v\n", query, args)
    }
    return p.db.QueryContext(ctx, query, args...)
}

// QueryRowContext 查询单条记录
func (p *PostgreSQLDatabase) QueryRowContext(ctx context.Context, query string, args ...interface{}) *sql.Row {
    if p.debug {
        fmt.Printf("[PostgreSQL] QueryRow: %s\nArgs: %v\n", query, args)
    }
    return p.db.QueryRowContext(ctx, query, args...)
}

// SelectContext 查询并映射到切片
func (p *PostgreSQLDatabase) SelectContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error {
    if p.debug {
        fmt.Printf("[PostgreSQL] Select: %s\nArgs: %v\n", query, args)
    }
    return p.db.SelectContext(ctx, dest, query, args...)
}

// GetContext 查询并映射到单个结构体
func (p *PostgreSQLDatabase) GetContext(ctx context.Context, dest interface{}, query string, args ...interface{}) error {
    if p.debug {
        fmt.Printf("[PostgreSQL] Get: %s\nArgs: %v\n", query, args)
    }
    return p.db.GetContext(ctx, dest, query, args...)
}

// NamedExecContext 执行命名参数 SQL
func (p *PostgreSQLDatabase) NamedExecContext(ctx context.Context, query string, arg interface{}) (sql.Result, error) {
    if p.debug {
        fmt.Printf("[PostgreSQL] NamedExec: %s\nArg: %v\n", query, arg)
    }
    return p.db.NamedExecContext(ctx, query, arg)
}

// PreparexContext 预编译 SQL
func (p *PostgreSQLDatabase) PreparexContext(ctx context.Context, query string) (*sqlx.Stmt, error) {
    if p.debug {
        fmt.Printf("[PostgreSQL] Prepare: %s\n", query)
    }
    return p.db.PreparexContext(ctx, query)
}
```

**文件**: `postgresql/register.go`

```go
package postgresql

import (
    "context"

    "github.com/firasdarwish/ore"

    "power-claw-bot/common/database"
    serverids "power-claw-bot/common/serverIds"
)

// Register 将 PostgreSQL 数据库注册到 ore 容器
func Register() {
    ore.RegisterFunc[database.IDatabase](ore.Singleton, func(ctx context.Context) (database.IDatabase, context.Context) {
        // 获取配置
        cfg := serverids.GetPowerClawConfig()
        dbConfig := cfg.GetDatabaseConfig()

        // 创建 PostgreSQL 实例
        db := NewPostgreSQLDatabase(dbConfig.URL, dbConfig.Debug)

        // 初始化数据库
        if err := db.Init(); err != nil {
            panic("初始化 PostgreSQL 数据库失败: " + err.Error())
        }

        return db, ctx
    })
}
```

---

## 6. 使用示例

### 6.1 基本查询

```go
// 获取 Repository
userRepo := repositories.NewUserRepository(db.GetDB(), db.GetDialect())

// 查询用户
user, err := userRepo.GetByUsername(ctx, "admin")
if err != nil {
    return err
}

fmt.Printf("用户: %s, 角色: %s\n", user.Username, user.Role)
```

### 6.2 条件查询

```go
// 使用 Builder 构建复杂查询
builder := db.GetBuilder()

query := builder.NewSelectBuilder("id", "username", "role").
    From("users").
    Where(builder.Eq{"is_enabled": true}).
    Where(builder.Or(
        builder.Eq{"role": "admin"},
        builder.Eq{"role": "tenant"},
    )).
    Where(builder.Like{"username": "%test%"}).
    OrderBy("created_at DESC").
    Limit(10).
    Offset(20)

sql, args, err := query.ToSql()
// sql: SELECT `id`, `username`, `role` FROM `users` 
//      WHERE `is_enabled` = ? 
//      AND (`role` = ? OR `role` = ?) 
//      AND `username` LIKE ?
//      ORDER BY `created_at` DESC
//      LIMIT 10
//      OFFSET 20
// args: [true, "admin", "tenant", "%test%"]

// 执行查询
var users []User
err = db.SelectContext(ctx, &users, sql, args...)
```

### 6.3 事务操作

```go
err := userRepo.WithTransaction(ctx, func(tx *sqlx.Tx) error {
    // 在事务中创建用户
    _, err := tx.ExecContext(ctx, 
        "INSERT INTO users (id, username, role) VALUES (?, ?, ?)",
        userID, username, role)
    if err != nil {
        return err
    }

    // 在事务中创建用户配置
    _, err = tx.ExecContext(ctx,
        "INSERT INTO user_configs (user_id, key, value) VALUES (?, ?, ?)",
        userID, "theme", "dark")
    if err != nil {
        return err
    }

    return nil
})
```

### 6.4 批量插入

```go
builder := db.GetBuilder()

// 构建批量插入
query := builder.Insert("users").
    Columns("id", "username", "role")

for _, user := range users {
    query = query.Values(user.ID, user.Username, user.Role)
}

sql, args, err := query.ToSql()
// sql: INSERT INTO users (id, username, role) VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)

_, err = db.ExecContext(ctx, sql, args...)
```

### 6.5 原生 SQL

```go
// 当需要特殊 SQL 时，可以直接使用原生查询
var count int
err := db.GetContext(ctx, &count, 
    "SELECT COUNT(*) FROM users WHERE created_at > ?", 
    time.Now().Add(-24*time.Hour).UnixMilli())
```

---

## 7. 依赖配置

### 7.1 go.mod

```go
module power-claw-bot/common

go 1.25.0

require (
    github.com/Masterminds/squirrel v1.5.4
    github.com/jmoiron/sqlx v1.4.0
    github.com/firasdarwish/ore v0.4.0
)
```

### 7.2 sqlite/go.mod

```go
module power-claw-bot/sqlite

go 1.25.0

require (
    power-claw-bot/common v0.0.0
    github.com/mattn/go-sqlite3 v1.14.22
    github.com/jmoiron/sqlx v1.4.0
)

replace power-claw-bot/common => ../common
```

### 7.3 postgresql/go.mod

```go
module power-claw-bot/postgresql

go 1.25.0

require (
    power-claw-bot/common v0.0.0
    github.com/lib/pq v1.10.9
    github.com/jmoiron/sqlx v1.4.0
)

replace power-claw-bot/common => ../common
```

---

## 8. 总结

### 8.1 方案优势

| 特性 | 说明 |
|------|------|
| **安全性** | Squirrel 自动参数化，防止 SQL 注入 |
| **轻量级** | 不引入重型 ORM，保持代码简洁 |
| **灵活性** | 保持 SQL 控制权，便于优化 |
| **类型安全** | sqlx StructScan 自动映射 |
| **社区支持** | 两个库都有活跃社区 |

### 8.2 文件清单

| 文件 | 说明 |
|------|------|
| `common/database/interface.go` | IDatabase 接口定义 |
| `common/database/dialect.go` | IDialect 方言接口 |
| `common/database/dialect_sqlite.go` | SQLiteDialect 实现 |
| `common/database/dialect_postgresql.go` | PostgreSQLDialect 实现 |
| `common/database/builder.go` | Builder (Squirrel 封装) |
| `common/database/repository.go` | IRepository 基础接口 |
| `sqlite/driver.go` | SQLiteDatabase 实现 |
| `sqlite/register.go` | SQLite 注册到 ore |
| `postgresql/driver.go` | PostgreSQLDatabase 实现 |
| `postgresql/register.go` | PostgreSQL 注册到 ore |

### 8.3 开发时间

| 阶段 | 任务 | 时间 |
|------|------|------|
| 1 | 添加依赖 | 0.5 天 |
| 2 | 定义接口和方言 | 1 天 |
| 3 | 实现 SQLite 驱动 | 1 天 |
| 4 | 实现 PostgreSQL 驱动 | 1 天 |
| 5 | 迁移现有服务 | 2-3 天 |
| 6 | 测试与优化 | 2 天 |
| **总计** | | **7-8 天** |
