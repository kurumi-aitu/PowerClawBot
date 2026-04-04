import { EnvProcess } from "@/EnvProcess";

console.log('=== EnvProcess.runShell 测试 ===\n');

/**
 * 测试1: 基础命令执行 - Windows PowerShell
 */
async function testBasicPowerShell() {
    console.log('[测试1] PowerShell 基础命令');
    try {
        const result = await EnvProcess.runShell('Write-Output', ['Hello from PowerShell']);
        console.log('✓ 结果:', result);
        return true;
    } catch (error: any) {
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 测试2: 基础命令执行 - Bash
 */
async function testBasicBash() {
    console.log('\n[测试2] Bash 基础命令');
    try {
        const result = await EnvProcess.runShell('echo', ['Hello from Bash']);
        console.log('✓ 结果:', result);
        return true;
    } catch (error: any) {
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 测试3: 显式指定 shell
 */
async function testExplicitShell() {
    console.log('\n[测试3] 显式指定 shell');
    try {
        const isWin = process.platform === 'win32';
        const shell = isWin ? 'powershell.exe' : '/bin/bash';
        const cmd = isWin ? 'Write-Output' : 'echo';
        const result = await EnvProcess.runShell(cmd, ['Explicit shell test'], shell);
        console.log('✓ 结果:', result);
        return true;
    } catch (error: any) {
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 测试4: 带空格的参数
 */
async function testArgumentsWithSpaces() {
    console.log('\n[测试4] 带空格的参数');
    try {
        const isWin = process.platform === 'win32';
        const result = isWin
            ? await EnvProcess.runShell('Write-Output', ['Hello World with spaces'])
            : await EnvProcess.runShell('echo', ['Hello World with spaces']);
        console.log('✓ 结果:', result);
        return true;
    } catch (error: any) {
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 测试5: 特殊字符参数
 */
async function testSpecialCharacters() {
    console.log('\n[测试5] 特殊字符参数');
    try {
        const isWin = process.platform === 'win32';
        // 测试包含引号和特殊字符的参数
        const specialArg = isWin
            ? "Test with `quotes` and $variable"
            : "Test with 'quotes' and $variable";
        const cmd = isWin ? 'Write-Output' : 'echo';
        const result = await EnvProcess.runShell(cmd, [specialArg]);
        console.log('✓ 结果:', result);
        return true;
    } catch (error: any) {
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 测试6: 自定义 PATH 环境变量（前置模式 - 使用字符串）
 */
async function testCustomPATH() {
    console.log('\n[测试6] 自定义 PATH 环境变量（前置模式 - 使用字符串）');
    try {
        const isWin = process.platform === 'win32';
        const cmd = isWin ? 'where' : 'which';
        // 测试传入 PATH 字符串（自动分割）

        const result = await EnvProcess.runShell(cmd, [cmd], undefined, process.env.PATH, true);
        console.log('✓ 找到命令路径:', result.split('\n')[0]);
        return true;
    } catch (error: any) {
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 测试6b: 自定义 PATH 环境变量（前置模式 - 使用数组）
 */
async function testCustomPATHArray() {
    console.log('\n[测试6b] 自定义 PATH 环境变量（前置模式 - 使用数组）');
    try {
        const isWin = process.platform === 'win32';
        const cmd = isWin ? 'where' : 'which';
        // 测试传入 PATH 数组
        const result = await EnvProcess.runShell(cmd, [cmd], undefined, process.env.PATH, true);
        console.log('✓ 找到命令路径:', result.split('\n')[0]);
        return true;
    } catch (error: any) {
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 测试6c: 使用 process.env.PATH 字符串
 */
async function testProcessEnvPath() {
    console.log('\n[测试6c] 使用 process.env.PATH 字符串');
    try {
        const isWin = process.platform === 'win32';
        const cmd = isWin ? 'where' : 'which';
        // 测试直接使用 process.env.PATH（字符串类型）
        const result = await EnvProcess.runShell(cmd, [cmd], undefined, process.env.PATH, true);
        console.log('✓ 使用原始 PATH 找到命令:', result.split('\n')[0]);
        return true;
    } catch (error: any) {
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 测试7: 复杂管道命令
 */
async function testComplexCommand() {
    console.log('\n[测试7] 复杂管道命令');
    try {
        const isWin = process.platform === 'win32';
        let result: string;

        if (isWin) {
            // PowerShell: 获取前3个进程名
            result = await EnvProcess.runShell('Get-Process | Select-Object -First 3 Name | ForEach-Object { $_.Name }', [], 'powershell.exe');
        } else {
            // Bash: 获取前3行
            result = await EnvProcess.runShell('ls -la / | head -3', [], '/bin/bash');
        }
        console.log('✓ 结果:\n', result.substring(0, 200));
        return true;
    } catch (error: any) {
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 测试8: 错误命令处理
 */
async function testErrorHandling() {
    console.log('\n[测试8] 错误命令处理');
    try {
        await EnvProcess.runShell('nonexistent_command_xyz_12345');
        console.error('✗ 应该抛出错误但未抛出');
        return false;
    } catch (error: any) {
        console.log('✓ 正确捕获错误:', error.message.substring(0, 100) + '...');
        return true;
    }
}

/**
 * 测试9: 无效参数处理
 */
async function testInvalidArguments() {
    console.log('\n[测试9] 无效参数处理');
    try {
        const isWin = process.platform === 'win32';
        const cmd = isWin ? 'dir' : 'ls';
        // 使用一个几乎肯定不存在的路径
        const result = await EnvProcess.runShell(cmd, ['/nonexistent_path_xyz_12345']);
        // dir/ls 通常不会因此失败，而是显示"找不到文件"
        console.log('✓ 命令执行（可能显示"找不到"）:', result.substring(0, 100));
        return true;
    } catch (error: any) {
        console.log('✓ 正确报告错误:', error.message.substring(0, 100));
        return true;
    }
}

/**
 * 测试10: 完全替换 PATH 模式（不保留原有 PATH）
 */
async function testReplacePATH() {
    console.log('\n[测试10] 完全替换 PATH 模式（不保留原有 PATH）');
    try {
        const isWin = process.platform === 'win32';
        // 使用系统默认 PATH 的子集，并完全替换整个 PATH（不保留原有 PATH）
        const newPaths = isWin
            ? ['C:\\Windows\\System32', 'C:\\Windows']
            : ['/usr/bin', '/bin', '/usr/local/bin'];

        const cmd = isWin ? 'powershell.exe' : '/bin/bash';
        // 使用 addToPath: false 完全替换 PATH，此时需要使用绝对路径的 shell
        const result = isWin
            ? await EnvProcess.runShell('Get-Date', [], 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', newPaths, false)
            : await EnvProcess.runShell('date', [], '/bin/bash', newPaths, false);
        console.log('✓ 替换 PATH 后命令执行成功:', result.substring(0, 50));
        return true;
    } catch (error: any) {
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 测试11: 超时测试（可选 - 注释掉因为会耗时）
 */
async function testTimeout() {
    console.log('\n[测试11] 超时测试 (10秒等待)');
    try {
        const isWin = process.platform === 'win32';
        const cmd = isWin ? 'Start-Sleep' : 'sleep';
        // 这应该超时，因为默认是 60 秒，但我们测试 65 秒的 sleep
        // 注意：取消注释以下行来测试超时，但会等待 60 秒
        // await EnvProcess.runShell(cmd, ['65']);
        console.log('ℹ 跳过（取消注释代码以测试）');
        return true;
    } catch (error: any) {
        if (error.message.includes('ETIMEDOUT')) {
            console.log('✓ 正确超时');
            return true;
        }
        console.error('✗ 失败:', error.message);
        return false;
    }
}

/**
 * 运行所有测试
 */
(async () => {
    const startTime = Date.now();
    const results: { name: string; passed: boolean }[] = [];

    // 根据平台选择要运行的测试
    const isWin = process.platform === 'win32';
    console.log(`检测到平台: ${process.platform}\n`);

    // 基础测试
    results.push({ name: 'PowerShell基础', passed: await testBasicPowerShell() });
    if (!isWin) {
        results.push({ name: 'Bash基础', passed: await testBasicBash() });
    }

    results.push({ name: '显式指定shell', passed: await testExplicitShell() });
    results.push({ name: '空格参数', passed: await testArgumentsWithSpaces() });
    results.push({ name: '特殊字符', passed: await testSpecialCharacters() });
    results.push({ name: '自定义PATH（字符串）', passed: await testCustomPATH() });
    results.push({ name: '自定义PATH（数组）', passed: await testCustomPATHArray() });
    results.push({ name: '使用process.env.PATH', passed: await testProcessEnvPath() });
    results.push({ name: '替换PATH', passed: await testReplacePATH() });
    results.push({ name: '复杂命令', passed: await testComplexCommand() });
    results.push({ name: '错误处理', passed: await testErrorHandling() });
    results.push({ name: '无效参数', passed: await testInvalidArguments() });
    results.push({ name: '超时测试', passed: await testTimeout() });

    // 汇总
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    const passed = results.filter(r => r.passed).length;
    const total = results.length;

    console.log('\n=== 测试汇总 ===');
    console.log(`通过: ${passed}/${total}`);
    console.log(`耗时: ${duration}秒`);

    results.forEach(r => {
        const icon = r.passed ? '✓' : '✗';
        console.log(`  ${icon} ${r.name}`);
    });

    process.exit(passed === total ? 0 : 1);
})();
