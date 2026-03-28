import { EnvManager } from "@/EnvManager";
import { PowerClawConfig } from "@xyxandwxx/common";

console.log('=== EnvManager 可靠性测试 ===\n');

const config = new PowerClawConfig('./test_data/config.json');
const env = new EnvManager();
env.config = config;

/**
 * 测试基础Shell命令执行
 */
async function testBasicShellCommand() {
    console.log('[测试1] 基础Shell命令执行');
    try {
        const result = await env.runShellCommand('echo "Hello World"');
        console.log('✓ 命令执行成功:', result);
        console.log('');
    } catch (error: any) {
        console.error('✗ 测试失败:', error.message);
        console.log('');
    }
}

/**
 * 测试指定Shell类型
 */
async function testSpecificShell() {
    console.log('[测试2] 指定Shell类型执行命令');
    try {
        // 在Windows上测试powershell
        const platform = process.platform;
        if (platform === 'win32') {
            const result = await env.runShellCommand('Write-Output "PowerShell Test"', 'powershell.exe');
            console.log('✓ PowerShell命令执行成功:', result);
        } else {
            const result = await env.runShellCommand('echo "Bash Test"', '/bin/bash');
            console.log('✓ Bash命令执行成功:', result);
        }
        console.log('');
    } catch (error: any) {
        console.error('✗ 测试失败:', error.message);
        console.log('');
    }
}

/**
 * 测试Python环境执行
 */
async function testPythonEnv() {
    console.log('[测试3] Python环境命令执行');
    try {
        console.log('→ 初始化Python环境（可能需要一些时间）...');
        const result = await env.runShellWithPythonEnv('python', ['--version']);
        console.log('✓ Python版本:', result);

        // 测试简单的Python命令
        const pythonCode = 'python -c "print(2 + 2)"';
        const calcResult = await env.runShellWithPythonEnv(pythonCode);
        console.log('✓ Python计算结果:', calcResult);
        console.log('');
    } catch (error: any) {
        console.error('✗ 测试失败:', error.message);
        console.log('');
    }
}

/**
 * 测试Node环境执行
 */
async function testNodeEnv() {
    console.log('[测试4] Node环境命令执行');
    try {
        console.log('→ 初始化Node环境（可能需要一些时间）...');
        const result = await env.runShellWithNodeEnv('node', ['--version']);
        console.log('✓ Node版本:', result);

        // 测试npm
        const npmResult = await env.runShellWithNodeEnv('npm', ['--version']);
        console.log('✓ NPM版本:', npmResult);
        console.log('');
    } catch (error: any) {
        console.error('✗ 测试失败:', error.message);
        console.log('');
    }
}

/**
 * 测试指定Python版本
 */
async function testSpecificPythonVersion() {
    console.log('[测试5] 指定Python版本执行命令');
    try {
        console.log('→ 安装并使用Python 3.11...');
        const result = await env.runShellWithPythonEnv('python', ['--version'], undefined, '3.11');
        console.log('✓ 指定Python版本执行成功:', result);
        console.log('');
    } catch (error: any) {
        console.error('✗ 测试失败:', error.message);
        console.log('');
    }
}

/**
 * 测试指定Node版本
 */
async function testSpecificNodeVersion() {
    console.log('[测试6] 指定Node版本执行命令');
    try {
        console.log('→ 安装并使用Node 20...');
        const result = await env.runShellWithNodeEnv('node', ['--version'], undefined, '20');
        console.log('✓ 指定Node版本执行成功:', result);
        console.log('');
    } catch (error: any) {
        console.error('✗ 测试失败:', error.message);
        console.log('');
    }
}

/**
 * 测试错误处理
 */
async function testErrorHandling() {
    console.log('[测试7] 错误处理机制');
    try {
        await env.runShellCommand('nonexistent_command_12345');
        console.error('✗ 应该抛出错误但未抛出');
        console.log('');
    } catch (error: any) {
        console.log('✓ 正确捕获了命令错误:', error.message.substring(0, 100) + '...');
        console.log('');
    }
}

/**
 * 测试复杂命令
 */
async function testComplexCommand() {
    console.log('[测试8] 复杂命令执行');
    try {
        const platform = process.platform;
        let result: string;
        if (platform === 'win32') {
            result = await env.runShellCommand('Get-Process | Select-Object -First 5', 'powershell.exe');
        } else {
            result = await env.runShellCommand('ls -la | head -n 5', '/bin/bash');
        }
        console.log('✓ 复杂命令执行成功（输出前100字符）:', result.substring(0, 100) + '...');
        console.log('');
    } catch (error: any) {
        console.error('✗ 测试失败:', error.message);
        console.log('');
    }
}

/**
 * 运行所有测试
 */
(async () => {
    const startTime = Date.now();

    try {
        // await testBasicShellCommand();
        // await testSpecificShell();
        // await testErrorHandling();
        // await testComplexCommand();
        await testPythonEnv();
        // await testNodeEnv();
        // await testSpecificPythonVersion();
        // await testSpecificNodeVersion();

        const duration = ((Date.now() - startTime) / 1000).toFixed(2);
        console.log(`\n=== 测试完成，总耗时: ${duration}秒 ===`);
    } catch (error: any) {
        console.error('\n致命错误:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
})();



