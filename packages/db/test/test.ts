import { Database } from '../src/database.js';
import { Entity, userTable } from '@xyxandwxx/common';
import { QueryBuilder, UpdateBuilder, CompareOp } from '@xyxandwxx/common';
import { User } from '@xyxandwxx/common';
import * as path from 'path';
import * as fs from 'fs';

/**
 * 数据库测试文件
 * 测试用户表的 CRUD 操作
 */

// 测试数据库路径
const TEST_DB_PATH = path.join(__dirname, 'test_data', 'test.db');

/**
 * 清理测试数据库
 */
function cleanupTestDb() {
    if (fs.existsSync(TEST_DB_PATH)) {
        fs.unlinkSync(TEST_DB_PATH);
        console.log('✓ 清理测试数据库');
    }
}

/**
 * 主测试流程
 */
async function runTests() {
    console.log('========================================');
    console.log('开始数据库测试');
    console.log('========================================\n');

    // 清理旧的测试数据库
    cleanupTestDb();

    // 创建数据库实例
    const db = new Database(TEST_DB_PATH);

    try {
        // ==================== 测试1: 数据库初始化 ====================
        console.log('【测试1】数据库初始化和表注册');
        db.registerTable<User>(userTable);
        await db.initDataBase();
        console.log('✓ 测试1通过\n');

        // ==================== 测试2: 插入数据 ====================
        console.log('【测试2】插入用户数据');

        const user1: User = {
            username: 'alice',
            email: 'alice@example.com',
            password: 'password123',
            role: 'admin'
        };

        const user2: User = {
            username: 'bob',
            email: 'bob@example.com',
            password: 'password456',
            role: 'user'
        };

        const user3: User = {
            username: 'charlie',
            email: 'charlie@example.com',
            password: 'password789',
            role: 'user'
        };

        const insertedUser1 = await db.insert(user1, userTable);
        const insertedUser2 = await db.insert(user2, userTable);
        const insertedUser3 = await db.insert(user3, userTable);

        console.log('✓ 插入用户1:', insertedUser1);
        console.log('✓ 插入用户2:', insertedUser2);
        console.log('✓ 插入用户3:', insertedUser3);
        console.log('✓ 测试2通过\n');

        // ==================== 测试3: 查询所有数据 ====================
        console.log('【测试3】查询所有用户');

        const allUsersQuery = new QueryBuilder<User>(userTable);
        const allUsers = await db.query<User>(allUsersQuery);

        console.log(`✓ 查询到 ${allUsers.length} 个用户:`);
        allUsers.forEach((user: User) => {
            console.log(`  - ${user.username} (${user.email}) - ${user.role}`);
        });
        console.log('✓ 测试3通过\n');

        // ==================== 测试4: 条件查询 ====================
        console.log('【测试4】条件查询 - 查询管理员用户');

        const adminQuery = new QueryBuilder<User>(userTable)
            .and((t) => t.role, CompareOp.Equal, 'admin');
        const admins = await db.query<User>(adminQuery);

        console.log(`✓ 查询到 ${admins.length} 个管理员:`);
        admins.forEach(user => {
            console.log(`  - ${user.username}`);
        });
        console.log('✓ 测试4通过\n');

        // ==================== 测试5: 选择特定字段 ====================
        console.log('【测试5】选择特定字段 - 只查询用户名和邮箱');

        const selectQuery = new QueryBuilder(userTable)
            .select((t) => t.username, (t) => t.email);
        const selectedUsers = await db.query(selectQuery);

        console.log(`✓ 查询到 ${selectedUsers.length} 个用户的用户名和邮箱:`);
        selectedUsers.forEach(user => {
            console.log(`  - ${user.username}: ${user.email}`);
        });
        console.log('✓ 测试5通过\n');

        // ==================== 测试6: 多条件查询 ====================
        console.log('【测试6】多条件查询 - 查询普通用户且用户名为bob');

        const multiCondQuery = new QueryBuilder(userTable)
            .and((t) => t.role, CompareOp.Equal, 'user')
            .and((t) => t.username, CompareOp.Equal, 'bob');
        const filteredUsers = await db.query(multiCondQuery);

        console.log(`✓ 查询到 ${filteredUsers.length} 个用户:`);
        filteredUsers.forEach(user => {
            console.log(`  - ${user.username} (${user.role})`);
        });
        console.log('✓ 测试6通过\n');

        // ==================== 测试7: LIKE 查询 ====================
        console.log('【测试7】LIKE 查询 - 查询邮箱包含example.com的用户');

        const likeQuery = new QueryBuilder(userTable)
            .and((t) => t.email, CompareOp.Like, '%example.com');
        const likeUsers = await db.query(likeQuery);

        console.log(`✓ 查询到 ${likeUsers.length} 个用户:`);
        likeUsers.forEach(user => {
            console.log(`  - ${user.username}: ${user.email}`);
        });
        console.log('✓ 测试7通过\n');

        // ==================== 测试8: 更新数据 ====================
        console.log('【测试8】更新数据 - 将bob的角色改为admin');

        const updateBuilder = new UpdateBuilder(userTable)
            .set((t) => t.role, 'admin')
            .and((t) => t.username, CompareOp.Equal, 'bob');

        const updatedCount = await db.update(updateBuilder);
        console.log(`✓ 更新了 ${updatedCount} 行数据`);

        // 验证更新结果
        const verifyQuery = new QueryBuilder(userTable)
            .and((t) => t.username, CompareOp.Equal, 'bob');
        const updatedBob = await db.query(verifyQuery);
        console.log(`✓ 验证更新结果: bob的角色为 ${updatedBob[0].role}`);
        console.log('✓ 测试8通过\n');

        // ==================== 测试9: 批量更新 ====================
        console.log('【测试9】批量更新 - 将所有普通用户的角色改为member');

        const batchUpdate = new UpdateBuilder(userTable)
            .set((t) => t.role, 'member')
            .and((t) => t.role, CompareOp.Equal, 'user');

        const batchUpdatedCount = await db.update(batchUpdate);
        console.log(`✓ 批量更新了 ${batchUpdatedCount} 行数据`);

        // 验证批量更新结果
        const verifyBatchQuery = new QueryBuilder(userTable);
        const afterBatchUpdate = await db.query(verifyBatchQuery);
        console.log('✓ 验证批量更新结果:');
        afterBatchUpdate.forEach(user => {
            console.log(`  - ${user.username}: ${user.role}`);
        });
        console.log('✓ 测试9通过\n');

        // ==================== 测试10: 删除数据 ====================
        console.log('【测试10】删除数据 - 删除用户charlie');

        const deleteQuery = new QueryBuilder(userTable)
            .and((t) => t.username, CompareOp.Equal, 'charlie');

        const deletedCount = await db.delete(deleteQuery);
        console.log(`✓ 删除了 ${deletedCount} 行数据`);

        // 验证删除结果
        const afterDeleteQuery = new QueryBuilder(userTable);
        const afterDelete = await db.query(afterDeleteQuery);
        console.log(`✓ 验证删除结果: 剩余 ${afterDelete.length} 个用户`);
        afterDelete.forEach(user => {
            console.log(`  - ${user.username}`);
        });
        console.log('✓ 测试10通过\n');

        // ==================== 测试11: IN 查询 ====================
        console.log('【测试11】IN 查询 - 查询用户名在指定列表中的用户');

        const inQuery = new QueryBuilder(userTable)
            .and((t) => t.username, CompareOp.In, ['alice', 'bob']);
        const inUsers = await db.query(inQuery);

        console.log(`✓ 查询到 ${inUsers.length} 个用户:`);
        inUsers.forEach(user => {
            console.log(`  - ${user.username}`);
        });
        console.log('✓ 测试11通过\n');

        // ==================== 测试12: 原始SQL查询 ====================
        console.log('【测试12】原始SQL查询 - 使用原生SQL查询用户数量');

        const countResult = await db.get<{ count: number }>(
            'SELECT COUNT(*) as count FROM users'
        );
        console.log(`✓ 数据库中共有 ${countResult?.count} 个用户`);
        console.log('✓ 测试12通过\n');

        // ==================== 测试13: 删除所有数据 ====================
        console.log('【测试13】删除所有数据');

        const deleteAllQuery = new QueryBuilder(userTable);
        const allDeletedCount = await db.delete(deleteAllQuery);
        console.log(`✓ 删除了 ${allDeletedCount} 行数据`);

        // 验证删除结果
        const finalQuery = new QueryBuilder(userTable);
        const finalUsers = await db.query(finalQuery);
        console.log(`✓ 验证删除结果: 剩余 ${finalUsers.length} 个用户`);
        console.log('✓ 测试13通过\n');

        // ==================== 所有测试完成 ====================
        console.log('========================================');
        console.log('✓ 所有测试通过！');
        console.log('========================================\n');

    } catch (error) {
        console.error('✗ 测试失败:', error);
        throw error;
    } finally {
        // 关闭数据库连接
        await db.close();
        console.log('✓ 数据库连接已关闭');

        // 清理测试数据库
        cleanupTestDb();
    }
}

// 运行测试
runTests().catch(error => {
    console.error('测试执行失败:', error);
    process.exit(1);
});
