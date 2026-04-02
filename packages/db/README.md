# Database Package

基于 SQLite 的数据库操作包，支持 Code First 和链式 SQL 构建。

## 功能特性

- ✅ **Code First**: 通过代码定义数据库结构，自动创建和更新表
- ✅ **链式 SQL 构建器**: 类型安全的链式 API，轻松构建复杂查询
- ✅ **自动表同步**: 检测表结构变化，自动添加新字段
- ✅ **TypeScript 支持**: 完整的类型定义和类型推断
- ✅ **SQL 注入防护**: 自动转义和参数化查询

## 安装

```bash
pnpm install
```

## 快速开始

### 1. 定义数据模型

```typescript
import { Entity, DatabaseField } from '@xyxandwxx/common';

// 定义接口
interface User {
    id?: number;
    username: string;
    email: string;
    age: number;
    is_active: boolean;
    created_at?: string;
}

// 定义表结构（Code First）
const userTable = new Entity<User>('users', [
    { name: 'id', type: 'INTEGER', isPrimaryKey: true },
    { name: 'username', type: 'TEXT', nullable: false },
    { name: 'email', type: 'TEXT', nullable: false },
    { name: 'age', type: 'INTEGER', nullable: false, defaultValue: 18 },
    { name: 'is_active', type: 'INTEGER', nullable: false, defaultValue: 1 },
    { name: 'created_at', type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
], '用户表');
```

### 2. 初始化数据库

```typescript
import { Database } from '@xyxandwxx/db';

// 创建数据库实例
const db = new Database('./myapp.db');

// 注册表结构
db.registerTable(userTable);

// 初始化数据库（自动创建或更新表结构）
await db.initDataBase();
```

### 3. 插入数据

```typescript
const newUser = await db.insert<User>(
    {
        username: 'john_doe',
        email: 'john@example.com',
        age: 25,
        is_active: true
    },
    userTable
);
console.log('插入成功:', newUser);
```

### 4. 查询数据

```typescript
import { QueryBuilder, CompareOp } from '@xyxandwxx/common';

// 查询所有用户
const allUsers = await db.query<Entity<User>, User>(
    new QueryBuilder<Entity<User>>(userTable)
);

// 条件查询
const activeUsers = await db.query<Entity<User>, User>(
    new QueryBuilder<Entity<User>>(userTable)
        .and((u: User) => u.is_active, CompareOp.Equal, true)
        .and((u: User) => u.age, CompareOp.GreateThan, 20)
);

// 选择特定字段
const usernames = await db.query<Entity<User>, User>(
    new QueryBuilder<Entity<User>>(userTable)
        .select((u: User) => u.username, (u: User) => u.email)
);

// LIKE 查询
const johnUsers = await db.query<Entity<User>, User>(
    new QueryBuilder<Entity<User>>(userTable)
        .and((u: User) => u.username, CompareOp.Like, '%john%')
);

// IN 查询
const specificAges = await db.query<Entity<User>, User>(
    new QueryBuilder<Entity<User>>(userTable)
        .and((u: User) => u.age, CompareOp.In, [25, 30, 35])
);
```

### 5. 更新数据

```typescript
import { UpdateBuilder } from '@xyxandwxx/common';

// 更新单个字段
const count = await db.update<Entity<User>>(
    new UpdateBuilder<Entity<User>>(userTable)
        .set((u: User) => u.age, 26)
        .and((u: User) => u.username, CompareOp.Equal, 'john_doe')
);

// 更新多个字段
await db.update<Entity<User>>(
    new UpdateBuilder<Entity<User>>(userTable)
        .set((u: User) => u.age, 31)
        .set((u: User) => u.is_active, false)
        .and((u: User) => u.id, CompareOp.Equal, 1)
);
```

### 6. 删除数据

```typescript
// 删除不活跃的用户
const deletedCount = await db.delete<Entity<User>>(
    new QueryBuilder<Entity<User>>(userTable)
        .and((u: User) => u.is_active, CompareOp.Equal, false)
);
```

### 7. 关闭数据库

```typescript
await db.close();
```

## Code First 工作原理

### 自动创建表

当你第一次运行程序时，数据库会：
1. 检测表是否存在
2. 如果不存在，根据 `Entity` 配置自动创建表
3. 创建主键、索引、约束等

### 自动更新表结构

当你修改 `Entity` 配置后再次运行，数据库会：
1. 检测现有表结构
2. 对比 `Entity` 配置
3. 自动添加新字段（SQLite 限制：不能删除或修改现有字段）

### 示例：添加新字段

```typescript
// 初始配置
const userTable = new Entity<User>('users', [
    { name: 'id', type: 'INTEGER', isPrimaryKey: true },
    { name: 'username', type: 'TEXT', nullable: false },
    { name: 'email', type: 'TEXT', nullable: false },
]);

// 第一次运行 - 创建表
await db.initDataBase();

// 修改配置，添加新字段
const userTable = new Entity<User>('users', [
    { name: 'id', type: 'INTEGER', isPrimaryKey: true },
    { name: 'username', type: 'TEXT', nullable: false },
    { name: 'email', type: 'TEXT', nullable: false },
    { name: 'phone', type: 'TEXT', nullable: true },  // 新字段
    { name: 'address', type: 'TEXT', nullable: true }, // 新字段
]);

// 第二次运行 - 自动添加新字段
await db.initDataBase();
```

## 比较操作符

```typescript
CompareOp.Equal              // =
CompareOp.NotEqual           // !=
CompareOp.LessThan           // <
CompareOp.GreateThan         // >
CompareOp.LessThanOrEqual    // <=
CompareOp.GreateThanOrEqual  // >=
CompareOp.Like               // LIKE
CompareOp.NotLike            // NOT LIKE
CompareOp.In                 // IN
CompareOp.NotIn              // NOT IN
```

## 运行示例

```bash
# 基础使用示例
pnpm run example:usage

# Code First 示例
pnpm run example:code-first
```

## SQLite 限制

由于 SQLite 的限制，Code First 有以下约束：

1. **只能添加字段**：不能删除或修改现有字段
2. **添加字段限制**：
   - 不能添加 PRIMARY KEY 约束
   - 不能添加 NOT NULL 约束（除非有 DEFAULT 值）
3. **表重建**：如果需要删除或修改字段，需要手动重建表

## API 文档

### Database

- `registerTable<E>(table: Entity<E>)`: 注册表结构
- `initDataBase()`: 初始化数据库并同步表结构
- `query<T, E>(query: QueryBuilder<T>)`: 查询数据
- `insert<E>(entity: E, table: Entity<E>)`: 插入数据
- `update<E>(update: UpdateBuilder<E>)`: 更新数据
- `delete<E>(query: QueryBuilder<E>)`: 删除数据
- `close()`: 关闭数据库连接

### QueryBuilder

- `select(...selectors)`: 选择字段
- `and(selector, op, value)`: 添加 AND 条件
- `or(selector, op, value)`: 添加 OR 条件
- `toSql()`: 生成 SQL 语句

### UpdateBuilder

- `set(selector, value)`: 设置更新字段
- `and(selector, op, value)`: 添加 AND 条件
- `or(selector, op, value)`: 添加 OR 条件
- `toSql()`: 生成 SQL 语句

### Entity

- `name`: 表名
- `columns`: 字段数组
- `comment`: 表注释
- `toCreateTableSQL()`: 生成建表 SQL

## 许可证

ISC
