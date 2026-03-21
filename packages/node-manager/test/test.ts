import { NodeManager } from '../src/nvm';

(async () => {
  console.log('开始测试 NodeManager...\n');

  const manager = new NodeManager({
    rootDir: 'D:\\workspace2\\nodejs-projects\\workflows\\packages\\node-manager\\test_data',
    baseUrl: 'https://mirrors.huaweicloud.com/nodejs/'
  });

  try {
    console.log('1. 测试初始化...');
    await manager.initialize();
    console.log('✓ 初始化成功\n');

    console.log('3. 测试获取所有可用版本...');
    const allVersions = await manager.listAllVersions();
    console.log(`✓ 获取到 ${allVersions.length} 个版本`);
    console.log('前5个版本:', allVersions.slice(0, 5).map(v => v.version), '\n');

    console.log('4. 测试获取已安装版本...');
    const installedVersions = await manager.getInstalledVersions();
    console.log(`✓ 已安装版本: ${installedVersions.length > 0 ? installedVersions.map(v => v.version).join(', ') : '无'}\n`);
    console.log('已安装 : ', installedVersions);

    console.log('5. 测试获取最新LTS版本...');
    const versions = await manager.listAllVersions();
    const ltsVersion = versions.find(v => v.lts);
    console.log(`✓ 最新LTS版本: ${ltsVersion?.version || '未找到'}\n`);

    console.log('6. 测试版本路径获取...');
    const versionPath = manager.getVersionPath('v20.0.0');
    console.log(`✓ 版本路径: ${versionPath}\n`);

    console.log('7. 测试版本标准化...');
    const normalized1 = manager['normalizeVersion']('20.0.0');
    const normalized2 = manager['normalizeVersion']('v20.0.0');
    console.log(`✓ 标准化结果: ${normalized1}, ${normalized2}\n`);

    console.log('8. 测试安装默认版本...');
    const defaultPath = await manager.installDefault();
    console.log(`✓ 默认版本安装路径: ${defaultPath}\n`);

    console.log('所有测试通过！');
  } catch (error) {
    console.error('测试失败:', error);
    process.exit(1);
  }
})();
