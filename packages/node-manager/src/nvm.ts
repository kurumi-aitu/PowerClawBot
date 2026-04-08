import axios from 'axios';
import fs from 'fs-extra';
import * as path from 'path';
import * as tar from 'tar';
import AdmZip from 'adm-zip';
import { spawn, exec } from 'child_process';
import * as https from 'https';
import * as http from 'http';

/**
 * Node.js 版本信息
 */
export interface NodeVersion {
    /**
     * Node.js 版本号
     */
    version: string;
    /**
     * 是否为 LTS 版本
     */
    lts: boolean;
    /**
     * 发布日期
     */
    date: string;
    /**
     * 下载文件列表
     */
    files: string[];
    /**
     * 是否已安装
     */
    installed: boolean;

    /**
     * Node.js 安装目录
     */
    nodeDir?: string;

    /**
     * Node.js 安装路径
     */
    path?: string;

    /**
     * npx 命令路径
     */
    npxPath?: string;

    /**
     * npm 命令路径
     */
    npmPath?: string;
}

/**
 * Node.js 管理器配置
 */
export interface NVMConfig {
  /**
   * Node.js 安装目录
   */
  rootDir?: string;
  /**
   * Node.js 下载镜像地址
   */
  baseUrl?: string;
}

/**
 * Node.js 管理器
 */
export class NodeManager {
    /**
     * Node.js 安装目录
     */
    private rootDir: string;
    /**
     * Node.js 管理器目录
     */
    private nvmDir: string;
    /**
     * Node.js 安装目录
     */
    private nodeDir: string;
    /**
     * Node.js 临时目录
     */
    private tempDir: string;
    /**
     * Node.js 下载镜像地址
     */
    private downloadBaseUrl: string;
    /**
     * Node.js 版本缓存
     */
    private versionCache: NodeVersion[] = [];

    /**
     * 构造函数
     * @param config Node.js 管理器配置
     */
    constructor(config: NVMConfig = {}) {
        this.rootDir = path.resolve(config.rootDir || process.cwd());
        this.nvmDir = path.join(this.rootDir, '.nvm');
        this.nodeDir = path.join(this.nvmDir, 'node');
        this.tempDir = path.join(this.nvmDir, 'temp');
        let baseUrl = config.baseUrl || 'https://mirrors.huaweicloud.com/nodejs/';
        if (!baseUrl.endsWith('/')) {
        baseUrl += '/';
        }
        this.downloadBaseUrl = baseUrl;
    }

    /**
     * 初始化Node.js管理器
     */
    async initialize(): Promise<void> {
        await fs.ensureDir(this.nvmDir);
        await fs.ensureDir(this.nodeDir);
        await fs.ensureDir(this.tempDir);

        // 初始化版本缓存
        this.versionCache = await this.listAllVersions();
    }
    
    /**
     * 获取所有可用的Node.js版本
     */
    private async getAllVersions(): Promise<NodeVersion[]> {
        if (this.versionCache.length === 0) {
        const response = await axios.get(`${this.downloadBaseUrl}index.json`);
        this.versionCache = response.data;
        }
        return this.versionCache;
    }

    /**
     * 获取所有可用的Node.js版本
     */
    async listAllVersions(): Promise<NodeVersion[]> {
        const allVersions = await this.getAllVersions();
        const installedVersions = await this.getInstalledVersions();
        // 转换到 Map<string, NodeVersion>
        const installedVersionMap = new Map(installedVersions.map(v => [v.version, v]));
        const platform = this.getPlatform();
        
        return allVersions.map((item: any) => {
            const isInstalled = installedVersionMap.has(item.version);
            if(isInstalled) {
                return installedVersionMap.get(item.version) as NodeVersion;
            } else {
                return item;
            }
        });
    }

    /**
     * 获取已安装的Node.js版本
     */
    async getInstalledVersions(): Promise<NodeVersion[]> {
        if (!await fs.pathExists(this.nodeDir)) {
        return [];
        }
        const versions = await fs.readdir(this.nodeDir);
        const versionNames = versions.filter((v: string) => v.startsWith('v'));
        
        const allVersions = await this.getAllVersions();
        const platform = this.getPlatform();
        
        return versionNames.map((version: string) => {
        const versionInfo = allVersions.find((item: any) => item.version === version);
        const versionPath = path.join(this.nodeDir, version);
        
        let npmPath: string;
        let npxPath: string;
        let nodePath: string;

        if (platform === 'win32') {
            nodePath = path.join(versionPath, 'node.exe');
            npmPath = path.join(versionPath, 'npm');
            npxPath = path.join(versionPath, 'npx');
        } else {
            nodePath = path.join(versionPath, 'bin', 'node');
            npmPath = path.join(versionPath, 'bin', 'npm');
            npxPath = path.join(versionPath, 'bin', 'npx');
        }
        
        return {
            version,
            lts: versionInfo ? versionInfo.lts !== false : false,
            date: versionInfo ? versionInfo.date : '',
            files: versionInfo ? versionInfo.files : [],
            installed: true,
            nodeDir: versionPath,
            path: nodePath,
            npmPath,
            npxPath
        };
        });
    }

    /**
     * 获取当前平台架构
     */
    private getPlatform(): string {
        return process.platform;
    }

    /**
     * 获取当前平台架构
     */
    private getArch(): string {
        return process.arch;
    }

    /**
     * 获取Node环境的下载地址
     * @param env 
     */
    public async getDownloadUrl(version : string): Promise<string> {
        const os = this.getPlatform();
        const arch = this.getArch();
        const versionUrl = `${this.downloadBaseUrl}v${version}/`;
        
        // 获取版本页面内容
        const response = await axios.get<string>(versionUrl);
        const html = response.data;
        
        // 解析HTML，提取所有下载链接
        const links: string[] = [];
        // 使用更灵活的正则表达式匹配下载链接，处理换行符和空格
        const linkRegex = /<a\s+href="([^"]+)"[^>]*>([^<]+)<\/a>/g;
        let match;
        
        while ((match = linkRegex.exec(html)) !== null) {
            const href = match[1];
            // 只保留压缩包和可执行文件，排除签名文件和目录
            if (href.match(/\.(zip|tar\.xz|tgz|tar\.gz|exe)$/i) && !href.match(/\.(crt|sig|sigstore|spdx\.json)$/i)) {
                links.push(href);
            }
        }
        
        // 根据操作系统和架构选择最优的下载链接
        let bestLink: string | undefined = undefined;
        if (os === 'win32') {
            // Windows平台
            if (arch === 'x64') {
                // 优先选择64位的zip包
                bestLink = links.find(link => link.match(/win-x64.*\.zip$/i)) || 
                            links.find(link => link.match(/x64.*\.zip$/i)) ||
                            links.find(link => link.match(/\.zip$/i));
            } else if (arch === 'arm64') {
                // 优先选择ARM64的zip包
                bestLink = links.find(link => link.match(/win-arm64.*\.zip$/i)) ||
                            links.find(link => link.match(/arm64.*\.zip$/i)) ||
                            links.find(link => link.match(/\.zip$/i));
            } else {
                // 其他架构，选择通用zip包
                bestLink = links.find(link => link.match(/win-x86.*\.zip$/i)) ||
                            links.find(link => link.match(/x86.*\.zip$/i)) ||
                            links.find(link => link.match(/\.zip$/i));
            }
        } else if (os === 'darwin') {
            // macOS平台
            if (arch === 'arm64') {
                // 优先选择ARM64的tar.gz包
                bestLink = links.find(link => link.match(/darwin-arm64.*\.tar\.gz$/i)) ||
                            links.find(link => link.match(/arm64.*\.tar\.gz$/i)) ||
                            links.find(link => link.match(/darwin.*\.tar\.gz$/i)) ||
                            links.find(link => link.match(/\.tar\.gz$/i));
            } else {
                // 其他架构，选择通用tar.gz包
                bestLink = links.find(link => link.match(/darwin-x64.*\.tar\.gz$/i)) ||
                            links.find(link => link.match(/x64.*\.tar\.gz$/i)) ||
                            links.find(link => link.match(/darwin.*\.tar\.gz$/i)) ||
                            links.find(link => link.match(/\.tar\.gz$/i));
            }
        } else {
            // Linux和其他平台
            if (arch === 'arm64' || arch === 'aarch64') {
                // 优先选择ARM64的tar.xz包
                bestLink = links.find(link => link.match(/linux-arm64.*\.tar\.xz$/i)) ||
                            links.find(link => link.match(/arm64.*\.tar\.xz$/i)) ||
                            links.find(link => link.match(/linux-arm64.*\.tar\.gz$/i)) ||
                            links.find(link => link.match(/arm64.*\.tar\.gz$/i)) ||
                            links.find(link => link.match(/\.tar\.xz$/i)) ||
                            links.find(link => link.match(/\.tar\.gz$/i));
            } else if (arch === 'x64') {
                // 优先选择64位的tar.xz包
                bestLink = links.find(link => link.match(/linux-x64.*\.tar\.xz$/i)) ||
                            links.find(link => link.match(/x64.*\.tar\.xz$/i)) ||
                            links.find(link => link.match(/linux-x64.*\.tar\.gz$/i)) ||
                            links.find(link => link.match(/x64.*\.tar\.gz$/i)) ||
                            links.find(link => link.match(/\.tar\.xz$/i)) ||
                            links.find(link => link.match(/\.tar\.gz$/i));
            } else {
                throw new Error(`不支持的架构: ${arch}`);
            }
        }
        if(!bestLink) {
            throw new Error(`未找到合适的下载链接，无法缓存环境 ${version}`);
        }
        return `${versionUrl}${bestLink}`;
    }

    /**
     * 标准化版本号
     */
    private normalizeVersion(version: string): string {
        if (!version.startsWith('v')) {
            return `v${version}`;
        }
        return version;
    }

    /**
     * 获取指定版本的路径
     */
    getVersionPath(version: string): NodeVersion | undefined {
        const normalizedVersion = this.normalizeVersion(version);
        return this.versionCache.find(item => item.version === normalizedVersion) as NodeVersion | undefined;
    }

    /**
     * 下载文件并显示进度
     */
    private async downloadWithProgress(url: string, filePath: string): Promise<void> {
        return new Promise((resolve, reject) => {
            const protocol = url.startsWith('https') ? https : http;
            
            protocol.get(url, (response) => {
                if (response.statusCode !== 200) {
                    reject(new Error(`下载失败: ${response.statusCode}`));
                    return;
                }

                const totalSize = parseInt(response.headers['content-length'] || '0', 10);
                let downloadedSize = 0;
                let lastProgress = 0;

                const fileStream = fs.createWriteStream(filePath);
                
                response.on('data', (chunk) => {
                    downloadedSize += chunk.length;
                    
                    if (totalSize > 0) {
                        const progress = Math.floor((downloadedSize / totalSize) * 100);
                        
                        if (progress - lastProgress >= 5 || progress === 100) {
                            const downloadedMB = (downloadedSize / 1024 / 1024).toFixed(2);
                            const totalMB = (totalSize / 1024 / 1024).toFixed(2);
                            process.stdout.write(`\r下载进度: ${progress}% (${downloadedMB}MB / ${totalMB}MB)`);
                            lastProgress = progress;
                        }
                    }
                });

                response.pipe(fileStream);

                fileStream.on('finish', () => {
                    process.stdout.write('\n');
                    fileStream.close();
                    resolve();
                });

                fileStream.on('error', (error) => {
                    fs.unlink(filePath, () => {});
                    reject(error);
                });

                response.on('error', (error) => {
                    fs.unlink(filePath, () => {});
                    reject(error);
                });
            }).on('error', (error) => {
                reject(error);
            });
        });
    }

    /**
     * 解压下载的文件
     */
    private async extractFile(filePath: string, targetDir: string): Promise<void> {
        if (filePath.endsWith('.zip')) {
            const zip = new AdmZip(filePath);
            const entries = zip.getEntries();
            
            for (const entry of entries) {
                const entryName = entry.entryName;
                const parts = entryName.split('/');
                
                if (parts.length > 1) {
                    const relativePath = parts.slice(1).join('/');
                    const targetPath = path.join(targetDir, relativePath);
                    
                    if (entry.isDirectory) {
                        await fs.ensureDir(targetPath);
                    } else {
                        const targetFileDir = path.dirname(targetPath);
                        await fs.ensureDir(targetFileDir);
                        
                        const buffer = entry.getData();
                        await fs.writeFile(targetPath, buffer);
                    }
                }
            }
        } else if (filePath.endsWith('.tar.gz') || filePath.endsWith('.tgz')) {
            await tar.x({
                file: filePath,
                cwd: targetDir,
                strip: 1
            });
        } else if (filePath.endsWith('.tar.xz')) {
            await new Promise<void>((resolve, reject) => {
                exec(`tar -xf "${filePath}" -C "${targetDir}" --strip-components=1`, (error: any) => {
                    if (error) {
                        reject(error);
                    } else {
                        resolve();
                    }
                });
            });
        } else {
            throw new Error(`不支持的文件格式: ${filePath}`);
        }
    }

    /**
     * 安装指定版本的 Node.js
     */
    async install(version: string): Promise<NodeVersion> {
        const normalizedVersion = this.normalizeVersion(version);
        const nodeVersion = this.getVersionPath(version);

        if(!nodeVersion) {
            throw new Error(`版本 ${normalizedVersion} 不存在`);
        }

        if (nodeVersion.installed) {
            console.log(`版本 ${normalizedVersion} 已经安装`);
            return nodeVersion;
        }

        console.log(`开始安装 Node.js ${normalizedVersion}...`);
        try {
            const downloadUrl = await this.getDownloadUrl(version.replace('v', ''));
            const fileName = path.basename(downloadUrl);
            const tempFilePath = path.join(this.tempDir, fileName);
            const versionPath = path.join(this.nodeDir, normalizedVersion);

            console.log(`下载地址: ${downloadUrl}`);
            await this.downloadWithProgress(downloadUrl, tempFilePath);
            console.log('下载完成');

            console.log('解压文件...');
            await fs.ensureDir(versionPath);
            await this.extractFile(tempFilePath, versionPath);
            console.log('解压完成');

            await fs.remove(tempFilePath);

            console.log(`✓ Node.js ${normalizedVersion} 安装成功`);

            // 更新版本缓存，标记为已安装并设置路径
            const platform = this.getPlatform();
            let nodePath: string;
            let npmPath: string;
            let npxPath: string;

            if (platform === 'win32') {
                nodePath = path.join(versionPath, 'node.exe');
                npmPath = path.join(versionPath, 'npm');
                npxPath = path.join(versionPath, 'npx');
            } else {
                nodePath = path.join(versionPath, 'bin', 'node');
                npmPath = path.join(versionPath, 'bin', 'npm');
                npxPath = path.join(versionPath, 'bin', 'npx');
            }

            const updatedVersion: NodeVersion = {
                ...nodeVersion,
                installed: true,
                nodeDir: versionPath,
                path: nodePath,
                npmPath,
                npxPath
            };

            // 更新缓存中的版本信息
            const index = this.versionCache.findIndex(v => v.version === normalizedVersion);
            if (index !== -1) {
                this.versionCache[index] = updatedVersion;
            }

            return updatedVersion;
        } catch (error) {
            console.error(`安装失败:`, error);
            throw error;
        }
    }

    /**
     * 安装默认的 LTS 版本
     * 优先返回已安装的最新版本，如果没有已安装的版本，则尝试安装 LTS 版本
     * 如果安装失败，会自动尝试前一个 LTS 版本，直到成功或没有可尝试的版本
     */
    async installDefault(): Promise<NodeVersion> {
        // 优先检查已安装的版本
        const installedVersions = await this.getInstalledVersions();

        if (installedVersions.length > 0) {
            // 对已安装的版本进行排序，选择最新版本
            installedVersions.sort((a, b) => {
                const aVer = a.version.replace('v', '').split('.').map(Number);
                const bVer = b.version.replace('v', '').split('.').map(Number);

                for (let i = 0; i < Math.max(aVer.length, bVer.length); i++) {
                    const aNum = aVer[i] || 0;
                    const bNum = bVer[i] || 0;
                    if (aNum !== bNum) {
                        return bNum - aNum; // 降序排列
                    }
                }
                return 0;
            });

            const latestInstalled = installedVersions[0];
            console.log(`✓ 使用已安装的版本: ${latestInstalled.version}`);
            return latestInstalled;
        }

        // 没有已安装的版本，尝试安装 LTS 版本
        const allVersions = await this.listAllVersions();
        const ltsVersions = allVersions.filter(v => v.lts);

        if (ltsVersions.length === 0) {
            throw new Error('未找到 LTS 版本');
        }

        console.log(`找到 ${ltsVersions.length} 个 LTS 版本，将依次尝试安装`);

        let lastError: Error | undefined;

        for (const ltsVersion of ltsVersions) {
            try {
                console.log(`\n尝试安装 LTS 版本: ${ltsVersion.version}`);
                const result = await this.install(ltsVersion.version);
                console.log(`✓ 成功安装 LTS 版本: ${ltsVersion.version}`);
                return result;
            } catch (error) {
                lastError = error as Error;
                console.error(`✗ 安装 ${ltsVersion.version} 失败: ${error instanceof Error ? error.message : String(error)}`);
                console.log(`将尝试下一个 LTS 版本...`);
            }
        }

        throw new Error(`所有 LTS 版本安装均失败。最后一次错误: ${lastError?.message || '未知错误'}`);
    }

    /**
     * 删除指定版本的 Node.js
     */
    async uninstall(version: string): Promise<void> {
        const normalizedVersion = this.normalizeVersion(version);
        const nodeVersion = this.getVersionPath(version);

        if (!nodeVersion || !nodeVersion.installed || !nodeVersion.nodeDir) {
            console.log(`版本 ${normalizedVersion} 未安装`);
            return;
        }

        await fs.remove(nodeVersion.nodeDir);

        // 更新缓存中的版本信息
        const index = this.versionCache.findIndex(v => v.version === normalizedVersion);
        if (index !== -1) {
            this.versionCache[index] = {
                ...this.versionCache[index],
                installed: false,
                nodeDir: undefined,
                path: undefined,
                npmPath: undefined,
                npxPath: undefined
            };
        }

        console.log(`✓ 已删除版本 ${normalizedVersion}`);
    }

    /**
     * 删除所有已安装的 Node.js 版本
     */
    async uninstallAll(): Promise<void> {
        const installedVersions = await this.getInstalledVersions();

        if (installedVersions.length === 0) {
            console.log('没有已安装的版本');
            return;
        }

        console.log(`将删除 ${installedVersions.length} 个已安装的版本`);

        for (const version of installedVersions) {
            await this.uninstall(version.version);
        }

        console.log('✓ 已删除所有版本');
    }

    /**
     * 解析版本号，支持通配符格式如 20.x, 22.x
     * @param version 版本号或版本模式
     * @returns 匹配的具体版本号，如果未找到则返回 undefined
     */
    private async resolveVersion(version: string): Promise<string | undefined> {
        // 如果包含 .x，则需要匹配最新的版本
        if (version.includes('.x')) {
            const installedVersions = await this.getInstalledVersions();

            // 移除 .x 后缀，获取主版本号
            const majorVersion = version.replace(/\.x$/, '');
            const normalizedMajor = this.normalizeVersion(majorVersion);

            // 过滤出匹配的版本
            const matchingVersions = installedVersions.filter(v =>
                v.version.startsWith(normalizedMajor)
            );

            if (matchingVersions.length === 0) {
                return undefined;
            }

            // 返回最新的匹配版本（版本列表通常已按时间排序）
            // 进行版本号排序，确保返回最新版本
            matchingVersions.sort((a, b) => {
                const aVer = a.version.replace('v', '').split('.').map(Number);
                const bVer = b.version.replace('v', '').split('.').map(Number);

                for (let i = 0; i < Math.max(aVer.length, bVer.length); i++) {
                    const aNum = aVer[i] || 0;
                    const bNum = bVer[i] || 0;
                    if (aNum !== bNum) {
                        return bNum - aNum; // 降序排列
                    }
                }
                return 0;
            });

            return matchingVersions[0].version;
        }

        // 普通版本号，直接返回
        return this.normalizeVersion(version);
    }

    /**
     * 获取指定版本的 Node.js 可执行文件路径
     * @param version Node.js 版本号，支持通配符格式如 "20.x", "22.x"
     * @returns Node.js 可执行文件的完整绝对路径，如果未安装则返回 undefined
     */
    async getNodeExecutablePath(version: string): Promise<string | undefined> {
        // 解析版本号（支持通配符）
        const resolvedVersion = await this.resolveVersion(version);

        if (!resolvedVersion) {
            return undefined;
        }

        const versionPath = path.resolve(this.nodeDir, resolvedVersion);

        // 检查版本是否已安装
        if (!await fs.pathExists(versionPath)) {
            return undefined;
        }

        const platform = this.getPlatform();
        let nodeExecutable: string;

        if (platform === 'win32') {
            nodeExecutable = path.resolve(versionPath, 'node.exe');
        } else {
            nodeExecutable = path.resolve(versionPath, 'bin', 'node');
        }

        // 检查可执行文件是否存在
        if (!await fs.pathExists(nodeExecutable)) {
            return undefined;
        }

        return nodeExecutable;
    }

    /**
     * 使用指定版本的 Node.js 执行脚本
     */
    async runScript(version: string, scriptPath: string, args: string[] = []): Promise<void> {
        const normalizedVersion = this.normalizeVersion(version);
        const nodeVersion = this.getVersionPath(version);

        if (!nodeVersion || !nodeVersion.installed || !nodeVersion.path) {
            throw new Error(`版本 ${normalizedVersion} 未安装`);
        }

        const nodeExecutable = nodeVersion.path;

        if (!await fs.pathExists(nodeExecutable)) {
            throw new Error(`Node.js 可执行文件未找到: ${nodeExecutable}`);
        }

        if (!await fs.pathExists(scriptPath)) {
            throw new Error(`脚本文件未找到: ${scriptPath}`);
        }

        return new Promise((resolve, reject) => {
            const child = spawn(nodeExecutable, [scriptPath, ...args], {
                stdio: 'inherit'
            });

            child.on('close', (code) => {
                if (code === 0) {
                    resolve();
                } else {
                    reject(new Error(`脚本执行失败，退出码: ${code}`));
                }
            });

            child.on('error', (error) => {
                reject(error);
            });
        });
    }
}
