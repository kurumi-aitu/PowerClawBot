import * as path from 'path';
import * as fs from 'fs-extra';
import { UvManager } from './uv-manager.js';
import type { PythonVersion, InstalledPython } from './types.js';

export class PythonVersionManager {
    /**
     * uv 管理器
     */
    public uvManager: UvManager;

    /**
     * 初始化 Python 版本管理器
     * @param rootDir 环境根目录
     * @param baseUrl uv 下载地址
     * @param indexUrl pypi 索引地址
     * @param UV_PYTHON_INSTALL_MIRROR uv 安装镜像地址
     */
    constructor(rootDir: string = process.cwd(), baseUrl?: string, indexUrl?: string, UV_PYTHON_INSTALL_MIRROR?: string) {
        this.uvManager = new UvManager(rootDir, baseUrl, indexUrl, UV_PYTHON_INSTALL_MIRROR);
    }

    async init(): Promise<void> {
        await this.uvManager.install();
    }

    async listPythonVersions(): Promise<PythonVersion[]> {
        const output = await this.uvManager.executeUvCommand('python list');
        const versions: PythonVersion[] = [];
        const lines = output.split('\n');

        for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine || trimmedLine.startsWith('cpython-') || trimmedLine.startsWith('pypy-')) {
                const parts = trimmedLine.split(/\s+/);
                if (parts.length >= 2) {
                    const version = parts[0];
                    const isLts = parts.includes('lts') || parts.includes('LTS');
                    versions.push({
                        version,
                        isLts,
                        url: ''
                    });
                }
            }
        }

        return versions;
    }

    async listInstalledPythonVersions(): Promise<InstalledPython[]> {
        const output = await this.uvManager.executeUvCommand('python list --only-installed');
        const installed: InstalledPython[] = [];
        const lines = output.split('\n');
        const seenVersions = new Set<string>();

        for (const line of lines) {
            const trimmedLine = line.trim();
            if (trimmedLine && (trimmedLine.startsWith('cpython-') || trimmedLine.startsWith('pypy-'))) {
                const parts = trimmedLine.split(/\s+/);
                if (parts.length >= 2) {
                    const fullVersion = parts[0];
                    if (seenVersions.has(fullVersion)) {
                        continue;
                    }
                    seenVersions.add(fullVersion);
                    const versionPath = parts[1];
                    
                    const versionParts = fullVersion.split('-');
                    const name = versionParts[0];
                    const version = versionParts[1];
                    
                    installed.push({
                        name,
                        version,
                        path: versionPath
                    });
                }
            }
        }

        return installed;
    }

    async installPythonVersion(version: string): Promise<string> {
        const installedVersions = await this.listInstalledPythonVersions();
        const findVersion = installedVersions.find(v => v.version.endsWith(version));
        if(findVersion) {
            return findVersion.path;
        }
        await this.uvManager.executeUvCommand(`python install ${version}`);
        return await this.getPythonVersionPath(version);
    }

    async getPythonVersionPath(version: string): Promise<string> {
        const installedVersions = await this.listInstalledPythonVersions();

        // 查找匹配的版本（完全匹配或前缀匹配）
        const matchedVersion = installedVersions.find(v => {
            return v.version === version || v.version.startsWith(version + '.');
        });

        if (!matchedVersion) {
            throw new Error(`Python version ${version} is not installed`);
        }

        return matchedVersion.path;
    }

    async uninstallAllPythonVersions(): Promise<void> {
        await this.uvManager.executeUvCommand('python uninstall --all');
    }

    async uninstallPythonVersion(version: string): Promise<void> {
        await this.uvManager.executeUvCommand(`python uninstall ${version}`);
    }

    /**
     * 对 Python 版本进行排序（降序）
     * @param versions Python 版本数组
     * @returns 排序后的版本数组（最新版本在前）
     */
    private sortVersionsDescending(versions: InstalledPython[]): InstalledPython[] {
        return versions.sort((a, b) => {
            const aVer = a.version.split('.').map(Number);
            const bVer = b.version.split('.').map(Number);

            for (let i = 0; i < Math.max(aVer.length, bVer.length); i++) {
                const aNum = aVer[i] || 0;
                const bNum = bVer[i] || 0;
                if (aNum !== bNum) {
                    return bNum - aNum; // 降序排列
                }
            }
            return 0;
        });
    }

    /**
     * 获取次新级别的稳定版本（2级版本号，如 3.12）
     */
    private async getSecondLatestStableVersion(): Promise<string> {
        const output = await this.uvManager.executeUvCommand('python list --all-versions');
        const lines = output.split('\n');
        const versionSet = new Set<string>();

        // 提取所有 Python 3.x 的2级版本号
        for (const line of lines) {
            const trimmedLine = line.trim();
            if (trimmedLine.startsWith('cpython-3.')) {
                const match = trimmedLine.match(/cpython-(\d+\.\d+)/);
                if (match) {
                    versionSet.add(match[1]);
                }
            }
        }

        if (versionSet.size === 0) {
            throw new Error('未找到可用的 Python 3.x 版本');
        }

        const versions = Array.from(versionSet);

        // 对版本号进行排序（降序）
        const sortedVersions = versions.sort((a, b) => {
            const aVer = a.split('.').map(Number);
            const bVer = b.split('.').map(Number);

            for (let i = 0; i < Math.max(aVer.length, bVer.length); i++) {
                const aNum = aVer[i] || 0;
                const bNum = bVer[i] || 0;
                if (aNum !== bNum) {
                    return bNum - aNum; // 降序排列
                }
            }
            return 0;
        });

        // 返回次新版本（如果只有一个版本，则返回该版本）
        return sortedVersions.length > 1 ? sortedVersions[1] : sortedVersions[0];
    }

    /**
     * 安装最新的 LTS 版本
     */
    async installLatestLTS(): Promise<InstalledPython> {
        const installedVersions = await this.listInstalledPythonVersions();
        const python3Versions = installedVersions.filter(v => v.version.startsWith('3.'));

        if (python3Versions.length > 0) {
            // 对版本号进行排序，返回最新版本
            const sortedVersions = this.sortVersionsDescending(python3Versions);
            return sortedVersions[0];
        }

        // 获取次新级别的稳定版本
        const versionToInstall = await this.getSecondLatestStableVersion();
        await this.uvManager.executeUvCommand(`python install ${versionToInstall}`);

        const newInstalledVersions = await this.listInstalledPythonVersions();
        if (newInstalledVersions.length > 0) {
            // 同样对新安装的版本进行排序
            const newPython3Versions = newInstalledVersions.filter(v => v.version.startsWith('3.'));
            if (newPython3Versions.length > 0) {
                const sortedVersions = this.sortVersionsDescending(newPython3Versions);
                return sortedVersions[0];
            }
        }
        throw new Error('无法找到安装的 LTS 版本');
    }

    async runPythonFile(version: string, filePath: string): Promise<string> {
        const absolutePath = path.resolve(filePath);
        if (!(await fs.pathExists(absolutePath))) {
            throw new Error(`文件不存在: ${absolutePath}`);
        }
        return await this.uvManager.executeUvCommand(`run --python ${version} ${absolutePath}`);
    }

    /**
     * 根据 2 级版本号获取 Python 可执行文件所在目录
     * @param version 2 级版本号，如 "3.12"
     * @returns python.exe 所在目录的绝对路径，如果版本不存在则返回 undefined
     */
    async getPythonVersionInfo(version: string): Promise<InstalledPython | undefined> {
        const installedVersions = await this.listInstalledPythonVersions();

        // 查找匹配的版本（只比较前两级版本号）
        const matchedVersion = installedVersions.find(v => {
            const versionParts = v.version.split('.');
            const inputParts = version.split('.');

            // 比较前两级版本号
            if (versionParts.length >= 2 && inputParts.length >= 2) {
                return versionParts[0] === inputParts[0] && versionParts[1] === inputParts[1];
            }

            return false;
        });

        // 确保返回的是绝对路径
        return matchedVersion;
    }
}

export * from './types.js';
export * from './config.js';
export * from './uv-manager.js';