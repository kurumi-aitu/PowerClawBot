# 数据库模块设置说明

## 当前状态

✅ 已完成：
- 数据库实现已从 `sqlite3` 迁移到 `better-sqlite3`
- 完整的测试文件已生成（13个测试用例）
- 修复了 User 表的 email 字段配置
- 项目 Node.js 版本已配置为 v24.14.1

⚠️ 待解决：
- Node.js 版本需要升级到 v24.14.1 才能运行测试

## Native 模块问题

`better-sqlite3` 是一个 native C++ 模块，需要为特定的 Node.js 版本编译。

### 当前问题

- **当前 Node.js 版本**: v24.8.0 (ABI v137)
- **问题**: better-sqlite3 没有为 v24.8.0 预编译的二进制文件
- **解决方案**: 升级到 Node.js v24.14.1

### 为什么需要升级？

1. **预编译二进制文件**: v24.14.1 是 LTS 版本，better-sqlite3 提供了预编译的 `.node` 文件
2. **避免编译**: 无需安装 Python 和 C++ 构建工具
3. **稳定性**: LTS 版本更稳定，适合生产环境

## 快速开始

### 1. 升级 Node.js 版本

使用 NVM (推荐)：
```bash
# 安装 v24.14.1
nvm install 24.14.1

# 切换到该版本
nvm use 24.14.1

# 或者使用项目根目录的 .nvmrc
cd <项目根目录>
nvm use
```

### 2. 重新安装依赖

```bash
cd <项目根目录>
pnpm install
```

### 3. 运行数据库测试

```bash
cd packages/db
npx tsx test/test.ts
```

## 测试覆盖

测试文件 `test/test.ts` 包含以下测试用例：

1. **数据库初始化** - 注册表和初始化数据库
2. **插入数据** - 插入3个测试用户
3. **查询所有数据** - 查询所有用户
4. **条件查询** - 查询特定角色的用户
5. **选择特定字段** - 只查询部分字段
6. **多条件查询** - AND 条件组合
7. **LIKE 查询** - 模糊匹配查询
8. **更新数据** - 单条数据更新
9. **批量更新** - 批量更新多条数据
10. **删除数据** - 删除单条数据
11. **IN 查询** - 查询列表中的数据
12. **原始SQL查询** - 使用原生SQL
13. **删除所有数据** - 清空表

## 数据库 API

### 初始化

```typescript
import { Database } from '@xyxandwxx/db';
import { userTable } from '@xyxandwxx/common';

const db = new Database('path/to/database.db');
db.registerTable(userTable);
await db.initDataBase();
```

### 插入数据

```typescript
const user = await db.insert({
    username: 'alice',
    email: 'alice@example.com',
    password: 'password123',
    role: 'admin'
}, userTable);
```

### 查询数据

```typescript
import { QueryBuilder, CompareOp } from '@xyxandwxx/common';

// 查询所有用户
const allUsers = await db.query(new QueryBuilder(userTable));

// 条件查询
const admins = await db.query(
    new QueryBuilder(userTable)
        .and((t) => t.role, CompareOp.Equal, 'admin')
);

// 选择特定字段
const usernames = await db.query(
    new QueryBuilder(userTable)
        .select((t) => t.username, (t) => t.email)
);
```

### 更新数据

```typescript
import { UpdateBuilder } from '@xyxandwxx/common';

const updatedCount = await db.update(
    new UpdateBuilder(userTable)
        .set((t) => t.role, 'admin')
        .and((t) => t.username, CompareOp.Equal, 'bob')
);
```

### 删除数据

```typescript
const deletedCount = await db.delete(
    new QueryBuilder(userTable)
        .and((t) => t.username, CompareOp.Equal, 'charlie')
);
```

## 故障排查

### 问题: better-sqlite3 无法加载

**错误信息**: `Error: Could not locate the bindings file`

**原因**: Node.js 版本不匹配或 better-sqlite3 未正确编译

**解决方案**:
1. 确认 Node.js 版本为 v24.14.1: `node --version`
2. 删除 node_modules: `rm -rf node_modules`
3. 重新安装: `pnpm install`

### 问题: 测试失败

**检查项**:
1. 数据库文件路径是否正确
2. 是否有文件写入权限
3. User 表结构是否匹配

## 相关文件

- `src/database.ts` - 数据库实现
- `test/test.ts` - 测试文件
- `packages/common/src/databaseId/index.ts` - 用户表配置
- `packages/common/src/datastructs/tables/user.ts` - 用户表接口
- `packages/common/src/datastructs/tables/linq.ts` - 查询构建器

## 技术栈

- **数据库**: SQLite (通过 better-sqlite3)
- **ORM风格**: QueryBuilder (类型安全的查询构建)
- **架构**: Code First (从代码生成数据库表结构)
