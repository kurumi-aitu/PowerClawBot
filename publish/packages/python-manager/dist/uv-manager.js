import * as fs from 'fs-extra';
import * as path from 'path';
import axios from 'axios';
import * as tar from 'tar';
import AdmZip from 'adm-zip';
import { createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { ensureDirectory } from './config.js';
import { execSync } from 'child_process';
const DEFAULT_UV_BASE_URL = 'https://github.com/astral-sh/uv/releases/download';
const GITHUB_API_URL = 'https://api.github.com/repos/astral-sh/uv/releases';
export class UvManager {
    baseUrl;
    /**
     * 最新版本号
     */
    latestVersion = null;
    /**
     * uv 安装目录
     */
    uvDir;
    /**
     * uv 缓存目录
     */
    cacheDir;
    /**
     * python 安装目录
     */
    pythonDir;
    /**
     * uv 工具目录
     */
    toolDir;
    /**
     * Python 包索引镜像源
     */
    indexUrl;
    /**
     * uv 安装镜像地址
     */
    UV_PYTHON_INSTALL_MIRROR;
    constructor(rootDir = process.cwd(), baseUrl, indexUrl, UV_PYTHON_INSTALL_MIRROR) {
        this.baseUrl = baseUrl;
        this.uvDir = path.join(rootDir, 'uv');
        this.cacheDir = path.join(rootDir, 'uv_cache');
        this.pythonDir = path.join(rootDir, 'python');
        this.toolDir = path.join(rootDir, 'uv_tool');
        this.indexUrl = indexUrl;
        this.UV_PYTHON_INSTALL_MIRROR = UV_PYTHON_INSTALL_MIRROR;
    }
    getBaseUrl() {
        return this.baseUrl || DEFAULT_UV_BASE_URL;
    }
    isGitee() {
        return this.getBaseUrl().includes('gitee.com');
    }
    getApiUrl() {
        if (this.isGitee()) {
            const ownerRepo = this.getOwnerAndRepo();
            if (ownerRepo) {
                const { owner, repo } = ownerRepo;
                return `https://gitee.com/api/v5/repos/${owner}/${repo}/releases`;
            }
        }
        return GITHUB_API_URL;
    }
    getOwnerAndRepo() {
        const baseUrl = this.getBaseUrl();
        const match = baseUrl.match(/gitee\.com\/([^\/]+)\/([^\/]+)/);
        if (match) {
            return {
                owner: match[1],
                repo: match[2]
            };
        }
        return null;
    }
    async install() {
        await ensureDirectory(this.uvDir);
        const uvPath = this.getUvPath();
        if (await fs.pathExists(uvPath)) {
            return uvPath;
        }
        const downloadUrl = await this.getDownloadUrl();
        const archiveExtension = downloadUrl.endsWith('.zip') ? '.zip' : '.tar.gz';
        const archivePath = path.join(this.uvDir, `uv-archive${archiveExtension}`);
        console.log(`正在下载 uv from ${downloadUrl} to ${archivePath}`);
        await this.downloadFile(downloadUrl, archivePath);
        console.log('正在解压 uv...');
        await this.extractArchive(archivePath, this.uvDir);
        await fs.remove(archivePath);
        console.log('uv 安装完成');
        return uvPath;
    }
    getUvPath() {
        const uvBinary = process.platform === 'win32' ? 'uv.exe' : 'uv';
        return path.join(this.uvDir, uvBinary);
    }
    async getLatestVersion() {
        if (this.latestVersion) {
            return this.latestVersion;
        }
        const apiUrl = this.getApiUrl();
        const response = await axios.get(apiUrl, {
            headers: {
                'User-Agent': 'python-manager'
            }
        });
        const releases = response.data;
        if (!releases || releases.length === 0) {
            throw new Error('无法获取 uv 版本列表');
        }
        if (this.isGitee()) {
            this.latestVersion = releases[0].tag_name || releases[0].name;
        }
        else {
            this.latestVersion = releases[0].tag_name;
        }
        if (!this.latestVersion) {
            throw new Error('无法获取 uv 版本');
        }
        return this.latestVersion;
    }
    async getDownloadUrl() {
        const platform = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
        const version = await this.getLatestVersion();
        let filename;
        if (platform === 'windows') {
            if (process.arch === 'x64') {
                filename = 'uv-x86_64-pc-windows-msvc.zip';
            }
            else {
                filename = 'uv-aarch64-pc-windows-msvc.zip';
            }
        }
        else if (platform === 'mac') {
            if (process.arch === 'arm64') {
                filename = 'uv-aarch64-apple-darwin.tar.gz';
            }
            else {
                filename = 'uv-x86_64-apple-darwin.tar.gz';
            }
        }
        else {
            if (process.arch === 'arm64') {
                filename = 'uv-aarch64-unknown-linux-gnu.tar.gz';
            }
            else {
                filename = 'uv-x86_64-unknown-linux-gnu.tar.gz';
            }
        }
        const baseUrl = this.getBaseUrl();
        return `${baseUrl}/${version}/${filename}`;
    }
    async downloadFile(url, outputPath) {
        const response = await axios({
            method: 'GET',
            url,
            responseType: 'stream',
            onDownloadProgress: (progressEvent) => {
                const percentCompleted = Math.round((progressEvent.loaded * 100) / (progressEvent.total || 1));
                const loadedMB = (progressEvent.loaded / 1024 / 1024).toFixed(2);
                const totalMB = ((progressEvent.total || 0) / 1024 / 1024).toFixed(2);
                process.stdout.write(`\r下载进度: ${percentCompleted}% (${loadedMB}MB / ${totalMB}MB)`);
            }
        });
        process.stdout.write('\r下载完成: 100%                      \n');
        await pipeline(response.data, createWriteStream(outputPath));
    }
    async extractArchive(archivePath, targetDir) {
        const platform = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
        if (archivePath.endsWith('.zip')) {
            await this.extractZip(archivePath, targetDir);
        }
        else {
            await this.extractTar(archivePath, targetDir);
        }
        if (platform !== 'windows') {
            const uvPath = this.getUvPath();
            await fs.chmod(uvPath, '755');
        }
    }
    async extractZip(zipPath, targetDir) {
        const zip = new AdmZip(zipPath);
        zip.extractAllTo(targetDir, true);
    }
    async extractTar(tarPath, targetDir) {
        await tar.x({
            file: tarPath,
            cwd: targetDir,
            strip: 1
        });
    }
    async isInstalled() {
        const uvPath = this.getUvPath();
        return await fs.pathExists(uvPath);
    }
    /**
     * 获取新的PATH环境变量
     */
    getNewPATH() {
        return this.uvDir + path.delimiter + process.env.PATH || '';
    }
    /**
     * 执行uv命令
     */
    async executeUvCommand(command) {
        if (!(await this.isInstalled())) {
            throw new Error('uv 没有安装!');
        }
        let targetCommand = '';
        if (process.platform === 'win32') {
            targetCommand = `
$env:UV_CACHE_DIR="${this.cacheDir}"; 
$env:UV_TOOL_DIR="${this.toolDir}"; 
$env:UV_PYTHON_INSTALL_DIR="${this.pythonDir}"; 
$env:UV_PYTHON_INSTALL_MIRROR="${this.UV_PYTHON_INSTALL_MIRROR || ''}"; 
${this.indexUrl ? `$env:UV_INDEX_URL="${this.indexUrl}";` : ''} 
uv ${command}
`;
        }
        else {
            targetCommand = `
export UV_CACHE_DIR="${this.cacheDir}"
export UV_TOOL_DIR="${this.toolDir}"
export UV_PYTHON_INSTALL_DIR="${this.pythonDir}"
export UV_PYTHON_INSTALL_MIRROR="${this.UV_PYTHON_INSTALL_MIRROR || ''}"
${this.indexUrl ? `export UV_INDEX_URL="${this.indexUrl}"` : ''}
uv ${command}
`;
        }
        console.log(`执行命令: uv ${command}`);
        const res = execSync(targetCommand, {
            env: {
                ...process.env,
                PATH: this.getNewPATH(),
                ...(this.indexUrl ? { UV_INDEX_URL: this.indexUrl } : {})
            },
            shell: process.platform === 'win32' ? 'powershell.exe' : undefined,
            encoding: process.platform === 'win32' ? 'ascii' : 'utf-8'
        });
        return res;
    }
}
