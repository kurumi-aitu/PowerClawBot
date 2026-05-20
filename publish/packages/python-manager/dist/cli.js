#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import { PythonVersionManager } from './index.js';
const program = new Command();
program
    .name('py-mgr')
    .description('基于 uv 的 python 版本管理工具')
    .version('1.0.0');
program
    .command('list')
    .description('列出所有可用的 Python 版本')
    .action(async () => {
    try {
        const manager = new PythonVersionManager();
        const versions = await manager.listPythonVersions();
        console.log(chalk.bold('\n可用的 Python 版本:\n'));
        versions.forEach(v => {
            const ltsMark = v.isLts ? chalk.green(' [LTS]') : '';
            console.log(`  ${chalk.cyan(v.version)}${ltsMark}`);
        });
        console.log('');
    }
    catch (error) {
        console.error(chalk.red('获取 Python 版本列表失败:'), error);
        process.exit(1);
    }
});
program
    .command('list-installed')
    .description('列出所有已安装的 Python 版本')
    .action(async () => {
    try {
        const manager = new PythonVersionManager();
        const versions = await manager.listInstalledPythonVersions();
        console.log(chalk.bold('\n已安装的 Python 版本:\n'));
        if (versions.length === 0) {
            console.log('  (没有安装任何版本)');
        }
        else {
            versions.forEach(v => {
                console.log(`  ${chalk.cyan(v.version)} - ${chalk.gray(v.path)}`);
            });
        }
        console.log('');
    }
    catch (error) {
        console.error(chalk.red('获取已安装版本失败:'), error);
        process.exit(1);
    }
});
program
    .command('install <version>')
    .description('安装指定版本的 Python')
    .action(async (version) => {
    try {
        const manager = new PythonVersionManager();
        console.log(chalk.blue(`正在安装 Python ${version}...`));
        const installPath = await manager.installPythonVersion(version);
        console.log(chalk.green(`✓ Python ${version} 安装成功`));
        console.log(chalk.gray(`  安装路径: ${installPath}`));
    }
    catch (error) {
        console.error(chalk.red(`安装 Python ${version} 失败:`), error);
        process.exit(1);
    }
});
program
    .command('install-lts')
    .description('安装最新的 LTS 版本')
    .action(async () => {
    try {
        const manager = new PythonVersionManager();
        console.log(chalk.blue('正在查找并安装最新的 LTS 版本...'));
        const installPath = await manager.installLatestLTS();
        console.log(chalk.green('✓ 最新 LTS 版本安装成功'));
        console.log(chalk.gray(`  安装路径: ${installPath}`));
    }
    catch (error) {
        console.error(chalk.red('安装 LTS 版本失败:'), error);
        process.exit(1);
    }
});
program
    .command('remove <version>')
    .description('删除指定版本的 Python')
    .action(async (version) => {
    try {
        const manager = new PythonVersionManager();
        await manager.uninstallPythonVersion(version);
        console.log(chalk.green(`✓ Python ${version} 已删除`));
    }
    catch (error) {
        console.error(chalk.red(`删除 Python ${version} 失败:`), error);
        process.exit(1);
    }
});
program
    .command('remove-all')
    .description('删除所有已安装的 Python 版本')
    .action(async () => {
    try {
        const manager = new PythonVersionManager();
        await manager.uninstallAllPythonVersions();
        console.log(chalk.green('✓ 所有 Python 版本已删除'));
    }
    catch (error) {
        console.error(chalk.red('删除所有版本失败:'), error);
        process.exit(1);
    }
});
program
    .command('path <version>')
    .description('获取指定版本的 Python 路径')
    .action(async (version) => {
    try {
        const manager = new PythonVersionManager();
        const versionPath = await manager.getPythonVersionPath(version);
        if (versionPath) {
            console.log(versionPath);
        }
        else {
            console.error(chalk.red(`Python ${version} 未安装`));
            process.exit(1);
        }
    }
    catch (error) {
        console.error(chalk.red('获取版本路径失败:'), error);
        process.exit(1);
    }
});
program
    .command('run <version> <script>')
    .description('使用指定版本执行 Python 脚本')
    .allowUnknownOption()
    .action(async (version, script, options) => {
    try {
        const manager = new PythonVersionManager();
        const args = process.argv.slice(process.argv.indexOf(script) + 1);
        await manager.runPythonFile(version, script);
    }
    catch (error) {
        console.error(chalk.red('执行脚本失败:'), error);
        process.exit(1);
    }
});
program.parse();
