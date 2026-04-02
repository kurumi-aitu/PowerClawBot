# 数据库模块

## 技术栈
- **数据库**: SQLite
- **后端语言**: Node.js
- **包管理**: npm/pnpm

## 功能特性

### 核心功能
- **动态表管理**: 支持动态创建、修改和删除数据表
- **泛型CRUD操作**: 支持对任意表的增删改查操作
- **用户管理**: 内置用户表和用户管理接口
- **类型查询**: 支持根据表类型查询相关数据

### 技术特点
- **类型安全**: 使用TypeScript泛型确保类型安全
- **内存模式**: 支持内存数据库模式，便于测试和开发
- **文件模式**: 支持持久化到文件的数据库模式

## 安装

### 依赖安装
```bash
pnpm add @xyxandwxx/db
```

### SQLite3 安装说明
在Windows环境下，sqlite3模块需要编译原生依赖。如果遇到安装问题，可以尝试以下方法：

1. **使用预编译版本**:
   ```bash
   npm install sqlite3 --build-from-source
   ```

2. **使用better-sqlite3替代**:
   如果sqlite3安装失败，可以修改代码使用better-sqlite3：
   ```bash
   pnpm remove sqlite3 sqlite
   pnpm add better-sqlite3
   ```
   然后修改database.ts中的驱动配置。

## 使用示例

### 基本使用

```typescript
import { databaseManager, userRepository, Repository } from '@xyxandwxx/db';

// 连接数据库
await databaseManager.connect(); // 内存模式
// 或持久化到文件
// await databaseManager.connect('./database.db');

// 动态创建表
await databaseManager.createTable('products', {
  id: {
    type: 'INTEGER',
    constraints: ['PRIMARY KEY', 'AUTOINCREMENT']
  },
  name: {
    type: 'TEXT',
    constraints: ['NOT NULL']
  },
  price: {
    type: 'REAL',
    constraints: ['NOT NULL']
  },
  type: {
    type: 'TEXT',
    constraints: ['NOT NULL']
  }
});

// 使用泛型仓库
interface Product {
  id?: number;
  name: string;
  price: number;
  type: string;
}

const productRepository = new Repository<Product>('products');

// 插入数据
const product = await productRepository.create({ name: '测试产品', price: 99.99, type: 'electronics' });

// 查询数据
const allProducts = await productRepository.findAll();
const electronics = await productRepository.findByType('electronics');

// 更新数据
const updatedProduct = await productRepository.update(product.id!, { price: 199.99 });

// 删除数据
await productRepository.delete(product.id!);

// 用户管理
const user = await userRepository.createUser({
  username: 'admin',
  email: 'admin@example.com',
  password: 'hashed_password',
  role: 'admin',
  status: 'active'
});

// 断开数据库连接
await databaseManager.disconnect();
```

### 接口说明

#### 数据库管理
- `databaseManager.connect(dbPath?: string)`: 连接数据库
- `databaseManager.disconnect()`: 断开数据库连接
- `databaseManager.createTable(tableName: string, schema: TableSchema)`: 创建表
- `databaseManager.dropTable(tableName: string)`: 删除表
- `databaseManager.alterTable(tableName: string, changes: AlterTableChanges)`: 修改表结构

#### 泛型仓库
- `Repository<T>.create(data: Omit<T, 'id'>)`: 创建数据
- `Repository<T>.findById(id: number)`: 根据ID查询
- `Repository<T>.findAll()`: 查询所有数据
- `Repository<T>.find(conditions: Partial<T>)`: 按条件查询
- `Repository<T>.update(id: number, data: Partial<T>)`: 更新数据
- `Repository<T>.delete(id: number)`: 删除数据
- `Repository<T>.findByType(type: string, conditions?: Partial<T>)`: 按类型查询

#### 用户管理
- `userRepository.createUser(userData: UserCreateData)`: 创建用户
- `userRepository.updateUser(userId: number, userData: Partial<User>)`: 更新用户
- `userRepository.deleteUser(userId: number)`: 删除用户
- `userRepository.findUser(conditions: Partial<User>)`: 按条件查询用户
- `userRepository.findAllUsers()`: 查询所有用户
- `userRepository.findByUsername(username: string)`: 根据用户名查询
- `userRepository.findByEmail(email: string)`: 根据邮箱查询

## 数据结构

### 用户表结构
| 字段名 | 类型 | 约束 | 描述 |
|-------|------|------|------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 用户ID |
| username | TEXT | UNIQUE NOT NULL | 用户名 |
| email | TEXT | UNIQUE NOT NULL | 邮箱 |
| password | TEXT | NOT NULL | 密码哈希 |
| created_at | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updated_at | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | 更新时间 |
| role | TEXT | DEFAULT 'user' | 用户角色 |
| status | TEXT | DEFAULT 'active' | 用户状态 |

## 注意事项

1. **安全性**: 本模块不包含密码加密功能，需要在使用时自行处理密码哈希。
2. **性能**: 对于大量数据操作，建议使用批量操作或事务。
3. **错误处理**: 建议在使用时添加适当的错误处理。
4. **SQL注入防护**: 本模块使用参数化查询，可有效防止SQL注入攻击。

## 开发与测试

### 构建
```bash
pnpm run build
```

### 测试
```bash
pnpm test
```

## 部署

### 生产环境
在生产环境中，建议：
1. 使用持久化数据库文件
2. 定期备份数据库
3. 配置适当的错误处理和日志记录
4. 考虑使用连接池提高性能
