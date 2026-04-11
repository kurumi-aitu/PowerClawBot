import { StdioClientTransport, type StdioServerParameters } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { MCPClientConfig } from './types.js';
import { BaseMCPClient } from './BaseMCPClient.js';
import { IProcessEnvManager } from '@xyxandwxx/common';
import fs from 'node:fs';
import path from 'node:path';

export class StdioMCPClient extends BaseMCPClient {
    /**
     * 环境变量管理器
     */
    private envManager : IProcessEnvManager;
    
    constructor(private baseDir: string, config: MCPClientConfig, envManager: IProcessEnvManager) {
        super(config);
        this.envManager = envManager;
        if (!config.command) {
            throw new Error('Command is required for stdio transport');
        }
    }

    /**
     * 检测环境依赖
     */
    private async checkDependency() {
        const { dependency, version } = this.config;
        
        if (dependency) {
            // 规范化版本号
            const normalizedVersion = this.normalizeVersion(version);
            
            // 检测环境是否安装
            if (dependency === 'python') {
                await this.checkPythonEnvironment(normalizedVersion);
            } else if (dependency === 'node') {
                await this.checkNodeEnvironment(normalizedVersion);
            }
        }
    }

    /**
     * 规范化版本号为 vxx.xx.xx 格式
     */
    private normalizeVersion(version?: string): string | undefined {
        if (!version) return undefined;
        
        // 确保版本号以 v 开头
        if (!version.startsWith('v')) {
            version = `v${version}`;
        }
        
        // 确保版本号格式为 vxx.xx.xx
        const versionRegex = /^v\d+\.\d+\.\d+$/;
        if (!versionRegex.test(version)) {
            // 尝试提取版本号并规范化
            const match = version.match(/\d+\.\d+\.\d+/);
            if (match) {
                return `v${match[0]}`;
            }
        }
        
        return version;
    }

    /**
     * 检测 Python 环境
     */
    private async checkPythonEnvironment(version?: string) {
        // 检查是否已安装指定版本
        const installedVersions = await this.envManager.listInstalledPythonVersions();
        const isInstalled = installedVersions.includes(version || '');
        
        if (!isInstalled && version) {
            // 如果未安装，安装指定版本
            await this.envManager.installPython(version);
        }
        
        // 检查项目依赖文件
        await this.checkPythonDependencies(version);
    }

    /**
     * 检测 Python 项目依赖
     */
    private async checkPythonDependencies(version?: string) {
        // 检查是否存在 uv project.toml 文件
        const projectTomlPath = path.join(this.baseDir, 'project.toml');
        if (fs.existsSync(projectTomlPath)) {
            // 使用 uv 初始化项目
            await this.envManager.runShellWithUvEnv('uv', ['sync'], 'powershell', this.baseDir);
            return;
        }
        
        // 检查是否存在 requirements.txt 文件
        const requirementsPath = path.join(this.baseDir, 'requirements.txt');
        if (fs.existsSync(requirementsPath)) {
            // 检查是否存在 .venv 目录
            const venvPath = path.join(this.baseDir, '.venv');
            if (!fs.existsSync(venvPath)) {
                const args = ['venv', '.venv'];
                if(version) {
                    args.push('--python', version);
                }
                // 创建虚拟环境
                await this.envManager.runShellWithUvEnv('uv', args, 'powershell', this.baseDir);
            }
            
            // 安装依赖
            await this.envManager.runShellWithUvEnv('uv', ['pip', 'install', '-r', 'requirements.txt', '-i', 'https://pypi.tuna.tsinghua.edu.cn/simple'], 'powershell', this.baseDir);  
        }
    }

    /**
     * 检测 Node 环境
     */
    private async checkNodeEnvironment(version?: string) {
        // 检查是否已安装指定版本
        const installedVersions = await this.envManager.listInstalledNodeVersions();
        const isInstalled = installedVersions.includes(version || '');
        
        if (!isInstalled && version) {
            // 如果未安装，安装指定版本
            await this.envManager.installNode(version);
        }
    }

    async createTransport(): Promise<Transport> {
        // 检测环境依赖
        await this.checkDependency();
        
        const { dependency, version } = this.config;
        const normalizedVersion = this.normalizeVersion(version);
        
        let PATH = process.env.PATH || '';
        
        // 根据依赖类型拼接 PATH
        if (dependency === 'python') {
            PATH = await this.envManager.joinPythonPATH(PATH, normalizedVersion);
        } else if (dependency === 'node') {
            PATH = await this.envManager.joinNodePATH(PATH, normalizedVersion);
        } else {
            // 默认同时包含 Python 和 Node 环境
            PATH = await this.envManager.joinPythonPATH(await this.envManager.joinNodePATH(PATH));
        }
        
        const serverParams: StdioServerParameters = {
            command: this.config.command!,
            args: this.config.args,
            cwd: this.baseDir,
            // @ts-ignore
            env: {
                ...process.env,
                PATH,
                ...this.config.env, // 合并配置中的自定义环境变量
            },

        };

        return new StdioClientTransport(serverParams);
    }
}
