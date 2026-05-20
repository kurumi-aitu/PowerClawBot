var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { autoWired } from "@xyxandwxx/autofac";
import { loggerId, powerClawConfigId } from "@xyxandwxx/common";
import path from "node:path";
import { PythonVersionManager } from "@xyxandwxx/python-manager";
import { NodeManager } from "@xyxandwxx/node-manager";
import { EnvProcess } from "./EnvProcess.js";
/**
 * 环境管理器
 */
export class EnvManager {
    /**
     * 环境配置
     */
    config;
    /**
     * Python版本管理器
     */
    pythonManager;
    /**
     * Node版本管理器
     */
    nodeManager;
    /**
     * 初始化环境管理器
     */
    logger;
    /**
     * 默认Python版本
     */
    defaultPythonVersion;
    /**
     * 默认Node版本
     */
    defaultNodeVersion;
    /**
     * 是否初始化
     */
    isInitialized = false;
    /**
     * 初始化环境管理器
     */
    async init() {
        if (this.isInitialized) {
            return;
        }
        if (!this.config) {
            throw new Error('PowerClawConfig is not initialized');
        }
        const envDir = path.join(this.config.rootDir, 'envs');
        if (!this.pythonManager) {
            this.pythonManager = new PythonVersionManager(path.join(envDir, 'python'), 'https://gitee.com/haogooder/uv/releases/download', 'https://pypi.tuna.tsinghua.edu.cn/simple', 'https://mirrors.ustc.edu.cn/github-release/astral-sh/python-build-standalone/');
            await this.pythonManager.init();
            this.defaultPythonVersion = await this.pythonManager.installLatestLTS();
            console.log(`默认Python版本信息 : `, this.defaultPythonVersion.version);
            // this.logger?.info(`默认Python版本信息 : `, this.defaultPythonVersion);
        }
        if (!this.nodeManager) {
            const nvmConfig = {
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
    async listInstalledPythonVersions() {
        await this.init();
        return (await this.pythonManager.listInstalledPythonVersions()).map(version => version.version);
    }
    /**
     * 列出已安装的Node.js版本
     * @returns 已安装的Node.js版本列表
     */
    async listInstalledNodeVersions() {
        await this.init();
        return (await this.nodeManager.getInstalledVersions()).map(version => version.version);
    }
    /**
     * 运行Shell命令
     * @param command 命令， 如 "echo"
     * @param shell 脚本解释器， 如 "powershell", "cmd", "bash" 等，可选
     * @param cwd 命令行的当前工作目录， 如 "C:\\Users\\Administrator\\Desktop\\test"，可选
     * @param timeoutMs 超时时间（毫秒），默认30000
     * @returns 命令执行结果
     */
    async runShellCommand(command, shell, cwd, timeoutMs = 30000, pythonVersion, nodeVersion) {
        return await EnvProcess.runShell(command, [], shell, [await this.joinPythonPATH(pythonVersion), await this.joinNodePATH(nodeVersion), await this.joinUvPATH()], true, undefined, cwd, timeoutMs);
    }
    async joinPythonPATH(PATH, version) {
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
            version = (await this.pythonManager.installLatestLTS()).version;
        }
        // 安装并获取 Python 版本信息
        await this.pythonManager.installPythonVersion(version);
        const versionInfo = await this.pythonManager.getPythonVersionInfo(version);
        if (!versionInfo) {
            throw new Error(`Python version ${version} not found`);
        }
        // 获取 Python 可执行文件所在的目录
        const pythonDir = path.dirname(versionInfo.path);
        // 拼接 PATH
        return `${pythonDir}${pathSeparator}${currentPATH}`;
    }
    async joinNodePATH(PATH, version) {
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
            const defaultNode = await this.nodeManager.installDefault();
            version = defaultNode.version;
        }
        // 安装并获取 Node 版本
        await this.nodeManager.install(version);
        const nodeVersion = this.nodeManager.getVersionPath(version);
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
    async joinUvPATH(PATH) {
        await this.init();
        // 如果没有提供 PATH，则使用当前进程的 PATH
        const currentPATH = PATH ?? process.env.PATH ?? '';
        // 确定 PATH 分隔符（Windows 使用 ';'，其他系统使用 ':'）
        const pathSeparator = process.platform === 'win32' ? ';' : ':';
        // 获取 Uv 可执行文件所在的目录
        const uvDir = path.dirname(this.pythonManager.uvManager.getUvPath());
        // 拼接 PATH
        return `${uvDir}${pathSeparator}${currentPATH}`;
    }
    async installNode(version) {
        return (await this.nodeManager.install(version)).version;
    }
    async installPython(version) {
        return await this.pythonManager.installPythonVersion(version);
    }
}
__decorate([
    autoWired(powerClawConfigId),
    __metadata("design:type", Object)
], EnvManager.prototype, "config", void 0);
__decorate([
    autoWired(loggerId),
    __metadata("design:type", Object)
], EnvManager.prototype, "logger", void 0);
