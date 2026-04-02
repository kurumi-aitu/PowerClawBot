import { databaseManager, userRepository, Repository } from '../src';
import { DatabaseConfig } from '@xyxandwxx/common/src/databaseId/database_config';

interface TestItem {
  id?: number;
  name: string;
  type: string;
  value: number;
}

async function testDatabase() {
  try {
    // 连接数据库
    console.log('连接数据库...');
    await databaseManager.connect(); // 使用内存模式
    console.log('数据库连接成功！');

    // 测试动态创建表
    console.log('\n测试动态创建表...');
    const testTableConfig = new DatabaseConfig<TestItem>('test_items', [
      { name: 'id', type: 'INTEGER', isPrimaryKey: true },
      { name: 'name', type: 'TEXT', nullable: false },
      { name: 'type', type: 'TEXT', nullable: false },
      { name: 'value', type: 'REAL', nullable: false }
    ]);
    await databaseManager.createTable(testTableConfig);
    console.log('表创建成功！');

    // 测试泛型仓库
    console.log('\n测试泛型仓库...');
    const testRepository = new Repository<TestItem>(testTableConfig);

    // 测试插入数据
    console.log('插入测试数据...');
    const item1 = await testRepository.create({ name: '测试项1', type: 'type1', value: 100 });
    const item2 = await testRepository.create({ name: '测试项2', type: 'type1', value: 200 });
    const item3 = await testRepository.create({ name: '测试项3', type: 'type2', value: 300 });
    console.log('插入成功:', item1, item2, item3);

    // 测试查询所有数据
    console.log('\n查询所有数据...');
    const allItems = await testRepository.findAll();
    console.log('所有数据:', allItems);

    // 测试按条件查询
    console.log('\n按条件查询...');
    const type1Items = await testRepository.find({ type: 'type1' });
    console.log('Type1数据:', type1Items);

    // 测试按类型查询
    console.log('\n按类型查询...');
    const type1ItemsByType = await testRepository.findByType('type1');
    console.log('按类型查询Type1:', type1ItemsByType);

    // 测试更新数据
    console.log('\n更新数据...');
    const updatedItem = await testRepository.update(item1.id!, { name: '更新后的测试项1', value: 150 });
    console.log('更新成功:', updatedItem);

    // 测试删除数据
    console.log('\n删除数据...');
    const deleteResult = await testRepository.delete(item2.id!);
    console.log('删除成功:', deleteResult);

    // 测试用户管理
    console.log('\n测试用户管理...');
    
    // 创建用户
    const user = await userRepository.createUser({
      username: 'testuser',
      email: 'test@example.com',
      password: 'hashedpassword',
      role: 'user'
    });
    console.log('用户创建成功:', user);

    // 查询用户
    const foundUser = await userRepository.findByUsername('testuser');
    console.log('查询用户成功:', foundUser);

    // 更新用户
    const updatedUser = await userRepository.updateUser(user.id!, { role: 'admin' });
    console.log('用户更新成功:', updatedUser);

    // 查询所有用户
    const allUsers = await userRepository.findAllUsers();
    console.log('所有用户:', allUsers);

    // 删除用户
    const userDeleteResult = await userRepository.deleteUser(user.id!);
    console.log('用户删除成功:', userDeleteResult);

    // 测试删除表
    console.log('\n测试删除表...');
    await databaseManager.dropTable('test_items');
    console.log('表删除成功！');

    // 断开数据库连接
    console.log('\n断开数据库连接...');
    await databaseManager.disconnect();
    console.log('数据库连接已断开！');

    console.log('\n所有测试通过！');
  } catch (error) {
    console.error('测试失败:', error);
  }
}

testDatabase();
