import { PythonVersionManager } from "../src/index";
import * as fs from 'fs-extra';
import * as path from 'path';

(async () => {
  const pyManager = new PythonVersionManager(
    'D:\\workspace2\\nodejs-projects\\workflows\\packages\\python-manager\\test_data',
    'https://gitee.com/haogooder/uv/releases/download',
    'https://pypi.tuna.tsinghua.edu.cn/simple'
  );

  console.log('========== 测试 PythonVersionManager ==========\n');

  try {
    console.log('1. 测试 init()');
    await pyManager.init();
    console.log('✓ init() 成功\n');

    console.log('2. 测试 listPythonVersions()');
    const availableVersions = await pyManager.listPythonVersions();
    console.log('可用的 Python 版本:');
    availableVersions.forEach(v => {
      console.log(`  - ${v.version} ${v.isLts ? '(LTS)' : ''}`);
    });
    console.log(`✓ listPythonVersions() 成功，共 ${availableVersions.length} 个版本\n`);

    console.log('3. 测试 listInstalledPythonVersions()');
    const installedVersions = await pyManager.listInstalledPythonVersions();
    console.log('已安装的 Python 版本:');
    installedVersions.forEach(v => {
      console.log(`  - ${v.name} ${v.version}: ${v.path}`);
    });
    console.log(`✓ listInstalledPythonVersions() 成功，共 ${installedVersions.length} 个版本\n`);

    console.log('4. 测试 installLatestLTS()');
    const ltsPath = await pyManager.installLatestLTS();
    console.log(`✓ installLatestLTS() 成功，路径: ${ltsPath}\n`);

    console.log('5. 测试 listInstalledPythonVersions() (安装后)');
    const installedVersionsAfter = await pyManager.listInstalledPythonVersions();
    console.log('已安装的 Python 版本 (安装后):');
    installedVersionsAfter.forEach(v => {
      console.log(`  - ${v.name} ${v.version}: ${v.path}`);
    });
    console.log(`✓ listInstalledPythonVersions() 成功，共 ${installedVersionsAfter.length} 个版本\n`);

    if (installedVersionsAfter.length > 0) {
      const testVersion = `${installedVersionsAfter[0].name}-${installedVersionsAfter[0].version}-windows-x86_64-none`;

      console.log('6. 测试 getPythonVersionPath()');
      try {
        const versionPath = await pyManager.getPythonVersionPath(testVersion);
        console.log(`✓ getPythonVersionPath() 成功，${testVersion} 路径: ${versionPath}\n`);
      } catch (error) {
        console.log(`✗ getPythonVersionPath() 失败: ${error}\n`);
      }

      console.log('7. 测试 runPythonFile()');
      const testScriptPath = path.join(__dirname, 'test_script.py');
      const testScriptContent = `
import sys
print(f"Python version: {sys.version}")
print("Hello from Python!")
`;
      await fs.ensureFile(testScriptPath);
      await fs.writeFile(testScriptPath, testScriptContent);
      
      try {
        const runOutput = await pyManager.runPythonFile(testVersion, testScriptPath);
        console.log('runPythonFile() 输出:');
        console.log(runOutput);
        console.log('✓ runPythonFile() 成功\n');
      } catch (error) {
        console.log(`✗ runPythonFile() 失败: ${error}\n`);
      }

      console.log('8. 测试 installPythonVersion()');
      console.log('注意: 跳过此测试以避免长时间等待安装\n');

      console.log('9. 测试 uninstallPythonVersion()');
      console.log('注意: 跳过此测试以保留已安装的版本\n');

      console.log('10. 测试 listInstalledPythonVersions() (最终)');
      const installedVersionsFinal = await pyManager.listInstalledPythonVersions();
      console.log('已安装的 Python 版本 (最终):');
      installedVersionsFinal.forEach(v => {
        console.log(`  - ${v.name} ${v.version}: ${v.path}`);
      });
      console.log(`✓ listInstalledPythonVersions() 成功，共 ${installedVersionsFinal.length} 个版本\n`);
    }

    console.log('11. 测试 uninstallAllPythonVersions()');
    console.log('注意: 此操作将卸载所有 Python 版本');
    console.log('跳过此测试以保留已安装的版本\n');

    console.log('========== 所有测试完成 ==========');

  } catch (error) {
    console.error('测试过程中发生错误:', error);
  }
})();
