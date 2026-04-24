import { autoWired } from "@xyxandwxx/autofac";
import { ILogger, IProcessEnvManager, loggerId, IPowerClawConfig, powerClawConfigId, ShellExecResult } from "@xyxandwxx/common";
import path from "node:path";
import { InstalledPython, PythonVersionManager } from "@xyxandwxx/python-manager";
import { NodeManager, NodeVersion, NVMConfig } from "@xyxandwxx/node-manager";
import { EnvProcess } from "./EnvProcess.js";


/**
 * 环境管理器
 */
export class EnvManager implements IProcessEnvManager {

    /**
     * 环境配置
     */
    @autoWired(powerClawConfigId)
    public config : IPowerClawConfig | undefined;
    /**
     * Python版本管理器
     */
    private pythonManager : PythonVersionManager | undefined;
    /**
     * Node版本管理器
     */
    private nodeManager : NodeManager | undefined;

    /**
     * 初始化环境管理器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;

    /**
     * 默认Python版本
     */
    private defaultPythonVersion : InstalledPython | undefined;

    /**
     * 默认Node版本
     */
    private defaultNodeVersion : NodeVersion | undefined;
    /**
     * 是否初始化
     */
    private isInitialized : boolean = false;

    /**
     * 初始化环境管理器
     */
    public async init() : Promise<void> {
        if (this.isInitialized) {
            return;
        }
        if (!this.config) {
            throw new Error('PowerClawConfig is not initialized');
        }

        const envDir = path.join(this.config!.rootDir, 'envs');

        if(!this.pythonManager) {
            this.pythonManager = new PythonVersionManager(path.join(envDir, 'python'), 'https://gitee.com/haogooder/uv/releases/download',
                'https://pypi.tuna.tsinghua.edu.cn/simple', 'https://mirrors.ustc.edu.cn/github-release/astral-sh/python-build-standalone/');
            await this.pythonManager.init();
            this.defaultPythonVersion = await this.pythonManager.installLatestLTS();
            console.log(`默认Python版本信息 : `, this.defaultPythonVersion.version);
            // this.logger?.info(`默认Python版本信息 : `, this.defaultPythonVersion);
        }
        if(!this.nodeManager) {
            const nvmConfig : NVMConfig = {
                rootDir: path.join(envDir, 'node'),
                baseUrl: 'https://mirrors.huaweicloud.com/nodejs/'
            };
            this.nodeManager = new NodeManager(nvmConfig);
            await this.nodeManager.initialize();
            const defaultNode = await this.nodeManager.installDefault();
            this.defaultNodeVersion = defaultNode;
            // this.logger?.info(`默认Node版本信息 : `, this.defaultNodeVersion);
        }
        this.isInitialized = true;
    }

    /**
     * 列出已安装的Python版本
     * @returns 已安装的Python版本列表
     */
    public async listInstalledPythonVersions() : Promise<string[]> {
        await this.init();
        return (await this.pythonManager!.listInstalledPythonVersions()).map(version => version.version);
    }

    /**
     * 列出已安装的Node.js版本
     * @returns 已安装的Node.js版本列表
     */
    public async listInstalledNodeVersions() : Promise<string[]> {
        await this.init();
        return (await this.nodeManager!.getInstalledVersions()).map(version => version.version);
    }

    async runShellWithPythonEnv(
        command: string,
        args?: string[],
        shell?: string,
        version?: string,
        cwd?: string,
        timeoutMs: number = 30000
    ): Promise<ShellExecResult> {
        await this.init();
        if(!version) {
            version = this.defaultPythonVersion?.version;
        }
        if(!version) {
            version = (await this.pythonManager!.installLatestLTS()).version;
        }
        await this.pythonManager!.installPythonVersion(version);
        const versionInfo = await this.pythonManager!.getPythonVersionInfo(version);
        if(!versionInfo) {
            throw new Error(`Python version ${version} not found`);
        }
        // 获取pythonExec 所在的目录
        const pythonDir = path.dirname(versionInfo.path);
        console.log('pythonDir:', pythonDir);
        return await EnvProcess.runShell(command, args, shell, [pythonDir], true, undefined, cwd, timeoutMs);
    }

    async runShellWithNodeEnv(
        command: string,
        args?: string[],
        shell?: string,
        version?: string,
        cwd?: string,
        timeoutMs: number = 30000
    ): Promise<ShellExecResult> {
        await this.init();
        if(!version) {
            version = this.defaultNodeVersion?.version;
        }
        if(!version) {
            const defaultNode = await this.nodeManager!.installDefault();
            version = defaultNode.version;
        }
        await this.nodeManager!.install(version);
        const nodeVersion = this.nodeManager!.getVersionPath(version);
        if(!nodeVersion || !nodeVersion.installed || !nodeVersion.path) {
            throw new Error(`Node version ${version} not found`);
        }
        // 获取node可执行文件所在的目录
        const nodeDir = path.dirname(nodeVersion.path);
        return await EnvProcess.runShell(command, args, shell, [nodeDir], true, undefined, cwd, timeoutMs);
    }

    /**
     * 运行Shell命令
     * @param command 命令， 如 "echo"
     * @param shell 脚本解释器， 如 "powershell", "cmd", "bash" 等，可选
     * @param cwd 命令行的当前工作目录， 如 "C:\\Users\\Administrator\\Desktop\\test"，可选
     * @param timeoutMs 超时时间（毫秒），默认30000
     * @returns 命令执行结果
     */
    async runShellCommand(command: string, shell?: string, cwd?: string, timeoutMs: number = 30000): Promise<ShellExecResult> {
        return await EnvProcess.runShell(command, [], shell, undefined, true, undefined, cwd, timeoutMs);
    }

    public async joinPythonPATH(PATH?: string, version?: string): Promise<string> {
        await this.init();

        // 如果没有提供 PATH，则使用当前进程的 PATH
        const currentPATH = PATH ?? process.env.PATH ?? '';

        // 确定 PATH 分隔符（Windows 使用 ';'，其他系统使用 ':'）
        const pathSeparator = process.platform === 'win32' ? ';' : ':';

        // 获取 Python 版本
        if (!version) {
            version = this.defaultPythonVersion?.version;
        }
        if (!version) {
            version = (await this.pythonManager!.installLatestLTS()).version;
        }

        // 安装并获取 Python 版本信息
        await this.pythonManager!.installPythonVersion(version);
        const versionInfo = await this.pythonManager!.getPythonVersionInfo(version);
        if (!versionInfo) {
            throw new Error(`Python version ${version} not found`);
        }

        // 获取 Python 可执行文件所在的目录
        const pythonDir = path.dirname(versionInfo.path);

        // 拼接 PATH
        return `${pythonDir}${pathSeparator}${currentPATH}`;
    }
    public async joinNodePATH(PATH?: string, version?: string): Promise<string> {
        await this.init();

        // 如果没有提供 PATH，则使用当前进程的 PATH
        const currentPATH = PATH ?? process.env.PATH ?? '';

        // 确定 PATH 分隔符（Windows 使用 ';'，其他系统使用 ':'）
        const pathSeparator = process.platform === 'win32' ? ';' : ':';

        // 获取 Node 版本
        if (!version) {
            version = this.defaultNodeVersion?.version;
        }
        if (!version) {
            const defaultNode = await this.nodeManager!.installDefault();
            version = defaultNode.version;
        }

        // 安装并获取 Node 版本
        await this.nodeManager!.install(version);
        const nodeVersion = this.nodeManager!.getVersionPath(version);
        if (!nodeVersion || !nodeVersion.installed || !nodeVersion.path) {
            throw new Error(`Node version ${version} not found`);
        }

        // 拼接 PATH
        return `${nodeVersion.nodeDir}${pathSeparator}${currentPATH}`;
    }

    /**
     * 合并Uv环境变量
     * @param PATH 环境变量
     * @returns 合并后的环境变量
     */
    public async joinUvPATH(PATH?: string): Promise<string> {
        await this.init();
        // 如果没有提供 PATH，则使用当前进程的 PATH
        const currentPATH = PATH ?? process.env.PATH ?? '';
        // 确定 PATH 分隔符（Windows 使用 ';'，其他系统使用 ':'）
        const pathSeparator = process.platform === 'win32' ? ';' : ':';
        // 获取 Uv 可执行文件所在的目录
        const uvDir = path.dirname(this.pythonManager!.uvManager.getUvPath());
        // 拼接 PATH
        return `${uvDir}${pathSeparator}${currentPATH}`;
    }

    /**
     * 运行Shell命令并设置 Uv 环境变量
     * @param command 命令
     * @param args 命令参数
     * @param shell 脚本解释器
     * @param cwd 命令行的当前工作目录
     * @param timeoutMs 超时时间（毫秒），默认30000
     * @returns 命令执行结果
     */
    async runShellWithUvEnv(command: string, args?: string[], shell?: string, cwd?: string, timeoutMs: number = 30000): Promise<ShellExecResult> {
        return await EnvProcess.runShell(command, args, shell, [this.pythonManager!.uvManager.getUvPath()], true, undefined, cwd, timeoutMs);
    }

    async installNode(version: string): Promise<string> {
        return (await this.nodeManager!.install(version)).version;
    }
    async installPython(version: string): Promise<string> {
        return await this.pythonManager!.installPythonVersion(version);
    }
}
