import * as path from 'path';
import * as fs from 'fs-extra';
import { UvManager } from './uv-manager';
import type { PythonVersion, InstalledPython } from './types';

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
     * 安装最新的 LTS 版本
     */
    async installLatestLTS(): Promise<InstalledPython> {
        const installedVersions = await this.listInstalledPythonVersions();
        const python3Versions = installedVersions.filter(v => v.version.startsWith('3.'));

        if (python3Versions.length > 0) {
            return python3Versions[python3Versions.length - 1];
        }

        await this.uvManager.executeUvCommand('python install 3');
        const newInstalledVersions = await this.listInstalledPythonVersions();
        if (newInstalledVersions.length > 0) {
            return newInstalledVersions[newInstalledVersions.length - 1];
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
    async getPythonExePath(version: string): Promise<string | undefined> {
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
        return matchedVersion?.path ? path.resolve(matchedVersion.path) : undefined;
    }
}

export * from './types';
export * from './config';
export * from './uv-manager';