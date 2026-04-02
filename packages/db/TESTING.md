# 测试指南

## 快速开始

运行所有测试：
```bash
pnpm test
```

## 测试类型

### 1. 单元测试（SQL 生成逻辑）

**推荐用于日常开发和 CI**

```bash
pnpm test:simple
```

测试 SQL 构建器的正确性，无需数据库连接：
- ✅ 快速（< 1 秒）
- ✅ 无需原生依赖
- ✅ 覆盖核心逻辑

### 2. 集成测试（完整功能）

**用于完整功能验证**

```bash
pnpm test:full
```

测试完整的数据库操作，包括：
- 数据库连接
- CRUD 操作
- Code First 同步
- 原始 SQL 执行

**注意**：需要 sqlite3 原生模块编译成功。

## 示例程序

### 基础用法示例

```bash
pnpm example:usage
```

演示：
- 插入数据
- 条件查询
- 更新数据
- 删除数据

### Code First 示例

```bash
pnpm example:code-first
```

演示：
- 定义表结构
- 自动创建表
- 自动同步字段
- 多表操作

## 测试覆盖

### SQL 生成测试

| 功能 | 测试用例 | 状态 |
|------|---------|------|
| CREATE TABLE | ✓ 主键、NOT NULL、DEFAULT | ✅ |
| SELECT * | ✓ 查询所有 | ✅ |
| SELECT fields | ✓ 选择特定字段 | ✅ |
| WHERE AND | ✓ 多条件组合 | ✅ |
| WHERE OR | ✓ OR 条件 | ✅ |
| LIKE | ✓ 模糊查询 | ✅ |
| IN | ✓ 范围查询 | ✅ |
| UPDATE | ✓ 单字段/多字段 | ✅ |
| DELETE | ✓ 条件删除 | ✅ |
| SQL 注入防护 | ✓ 转义测试 | ✅ |
| NULL 处理 | ✓ NULL 值 | ✅ |
| 布尔值转换 | ✓ true/false → 1/0 | ✅ |

### 数据库操作测试

| 功能 | 测试用例 | 状态 |
|------|---------|------|
| 初始化 | ✓ 连接、注册表 | ✅ |
| INSERT | ✓ 返回 ID | ✅ |
| SELECT | ✓ 查询结果 | ✅ |
| UPDATE | ✓ 更新行数 | ✅ |
| DELETE | ✓ 删除行数 | ✅ |
| Code First | ✓ 创建表、添加字段 | ✅ |
| 原始 SQL | ✓ exec/run/all/get | ✅ |
| 错误处理 | ✓ 异常捕获 | ✅ |

## 开发工作流

### 添加新功能

1. **写测试**：在 `test/database_test_simple.ts` 添加测试用例
2. **实现功能**：在 `src/` 实现功能
3. **运行测试**：`pnpm test` 验证
4. **添加示例**：在 `examples/` 添加使用示例（可选）

### 修复 Bug

1. **重现 Bug**：添加失败的测试用例
2. **修复代码**：修改实现
3. **验证修复**：测试通过

### 代码审查

1. **运行测试**：`pnpm test`
2. **查看覆盖**：确认新功能有测试
3. **运行示例**：`pnpm example:code-first`

## CI/CD 配置

### GitHub Actions 示例

\`\`\`yaml
name: Test

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'pnpm'
      - run: pnpm install
      - run: pnpm test  # 使用简化版测试
\`\`\`

## 调试技巧

### 1. 查看生成的 SQL

```typescript
const query = new QueryBuilder(userTable)
    .and((u: User) => u.age, CompareOp.GreateThan, 25);

console.log(query.toSql());
// 输出: SELECT * FROM users WHERE age > 25
```

### 2. 查看数据库文件

测试生成的数据库保存在 `./test_data/test.db`，使用 SQLite 工具打开查看。

### 3. 启用数据库日志

Database 类会自动输出 SQL 日志：

```
[Database] 执行查询: SELECT * FROM users WHERE age > 25
[Database] 执行插入: INSERT INTO users (...) VALUES (...)
[Database] 执行更新: UPDATE users SET age = 26 WHERE id = 1
```

## 性能测试

### 插入性能

```typescript
const start = Date.now();

for (let i = 0; i < 1000; i++) {
    await db.insert({ username: `user${i}`, ... }, userTable);
}

const elapsed = Date.now() - start;
console.log(`插入 1000 条数据耗时: ${elapsed}ms`);
```

### 查询性能

```typescript
const start = Date.now();

const users = await db.query(
    new QueryBuilder(userTable)
        .and((u: User) => u.age, CompareOp.GreateThan, 25)
);

const elapsed = Date.now() - start;
console.log(`查询耗时: ${elapsed}ms，返回 ${users.length} 条`);
```

## 常见问题

### Q: 测试失败，提示找不到模块？

```bash
pnpm install
cd packages/common && pnpm build
cd ../db && pnpm test
```

### Q: sqlite3 编译失败？

使用简化版测试：
```bash
pnpm test:simple
```

### Q: 如何添加新的测试用例？

1. 打开 `test/database_test_simple.ts`
2. 添加新的测试函数
3. 在 `tests` 数组中注册
4. 运行 `pnpm test` 验证

### Q: 如何查看测试覆盖率？

目前使用简单的断言测试。如需覆盖率报告，可以集成 `c8` 或 `nyc`：

```bash
pnpm add -D c8
# package.json: "test:coverage": "c8 tsx test/database_test_simple.ts"
pnpm test:coverage
```

## 贡献指南

提交 PR 前请确保：
1. ✅ 所有测试通过：`pnpm test`
2. ✅ 添加了新功能的测试用例
3. ✅ 更新了相关文档
4. ✅ 代码风格一致

## 参考资料

- [SQLite 文档](https://www.sqlite.org/docs.html)
- [TypeScript 泛型](https://www.typescriptlang.org/docs/handbook/2/generics.html)
- [SQL 注入防护](https://owasp.org/www-community/attacks/SQL_Injection)
