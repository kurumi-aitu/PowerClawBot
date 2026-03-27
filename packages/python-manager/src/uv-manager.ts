import * as fs from 'fs-extra';
import * as path from 'path';
import axios from 'axios';
import * as tar from 'tar';
import * as unzipper from 'unzipper';
import { createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import type { UvConfig } from './types';
import { ensureDirectory } from './config';
import { execSync } from 'child_process';

const DEFAULT_UV_BASE_URL = 'https://github.com/astral-sh/uv/releases/download';
const GITHUB_API_URL = 'https://api.github.com/repos/astral-sh/uv/releases';

export class UvManager {
  /**
   * 最新版本号
   */
  private latestVersion: string | null = null;

  /**
   * uv 安装目录
   */
  private uvDir: string;

  /**
   * uv 缓存目录
   */
  private cacheDir: string;

  /**
   * python 安装目录
   */
  private pythonDir : string;

  /**
   * uv 工具目录
   */
  private toolDir : string;

  /**
   * Python 包索引镜像源
   */
  private indexUrl?: string;

  /**
   * uv 安装镜像地址
   */
  private UV_PYTHON_INSTALL_MIRROR?: string;

  constructor(rootDir: string = process.cwd(), private baseUrl?: string, indexUrl?: string, UV_PYTHON_INSTALL_MIRROR?: string) {
    this.uvDir = path.join(rootDir, 'uv');
    this.cacheDir = path.join(rootDir, 'uv_cache');
    this.pythonDir = path.join(rootDir, 'python');
    this.toolDir = path.join(rootDir, 'uv_tool');
    this.indexUrl = indexUrl;
    this.UV_PYTHON_INSTALL_MIRROR = UV_PYTHON_INSTALL_MIRROR;
  }

  private getBaseUrl(): string {
    return this.baseUrl || DEFAULT_UV_BASE_URL;
  }

  private isGitee(): boolean {
    return this.getBaseUrl().includes('gitee.com');
  }

  private getApiUrl(): string {
    if (this.isGitee()) {
      const ownerRepo = this.getOwnerAndRepo();
      if (ownerRepo) {
        const { owner, repo } = ownerRepo;
        return `https://gitee.com/api/v5/repos/${owner}/${repo}/releases`;
      }
    }
    return GITHUB_API_URL;
  }

  private getOwnerAndRepo(): { owner: string; repo: string } | null {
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

  async install(): Promise<string> {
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

  getUvPath(): string {
    const uvBinary = process.platform === 'win32' ? 'uv.exe' : 'uv';
    return path.join(this.uvDir, uvBinary);
  }

  private async getLatestVersion(): Promise<string> {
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
    } else {
      this.latestVersion = releases[0].tag_name;
    }

    if (!this.latestVersion) {
      throw new Error('无法获取 uv 版本');
    }
    return this.latestVersion;
  }

  private async getDownloadUrl(): Promise<string> {
    const platform = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
    const version = await this.getLatestVersion();
    let filename: string;

    if (platform === 'windows') {
      if (process.arch === 'x64') {
        filename = 'uv-x86_64-pc-windows-msvc.zip';
      } else {
        filename = 'uv-aarch64-pc-windows-msvc.zip';
      }
    } else if (platform === 'mac') {
      if (process.arch === 'arm64') {
        filename = 'uv-aarch64-apple-darwin.tar.gz';
      } else {
        filename = 'uv-x86_64-apple-darwin.tar.gz';
      }
    } else {
      if (process.arch === 'arm64') {
        filename = 'uv-aarch64-unknown-linux-gnu.tar.gz';
      } else {
        filename = 'uv-x86_64-unknown-linux-gnu.tar.gz';
      }
    }

    const baseUrl = this.getBaseUrl();
    return `${baseUrl}/${version}/${filename}`;
  }

  private async downloadFile(url: string, outputPath: string): Promise<void> {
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

  private async extractArchive(archivePath: string, targetDir: string): Promise<void> {
    const platform = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';

    if (archivePath.endsWith('.zip')) {
      await this.extractZip(archivePath, targetDir);
    } else {
      await this.extractTar(archivePath, targetDir);
    }

    if (platform !== 'windows') {
      const uvPath = this.getUvPath();
      await fs.chmod(uvPath, '755');
    }
  }

  private async extractZip(zipPath: string, targetDir: string): Promise<void> {
    return new Promise((resolve, reject) => {
      fs.createReadStream(zipPath)
        .pipe(unzipper.Extract({ path: targetDir }))
        .on('close', resolve)
        .on('error', reject);
    });
  }

  private async extractTar(tarPath: string, targetDir: string): Promise<void> {
    await tar.x({
      file: tarPath,
      cwd: targetDir,
      strip: 1
    });
  }

  async isInstalled(): Promise<boolean> {
    const uvPath = this.getUvPath();
    return await fs.pathExists(uvPath);
  }

  /**
   * 获取新的PATH环境变量
   */
  private getNewPATH() : string {
    return this.uvDir + path.delimiter + process.env.PATH || '';
  }

  /**
   * 执行uv命令
   */
  public async executeUvCommand(command: string): Promise<string> {
    if(!(await this.isInstalled())) {
        throw new Error('uv 没有安装!');
    }
    let targetCommand = '';
    if(process.platform === 'win32') {
      targetCommand = `
$env:UV_CACHE_DIR="${this.cacheDir}"; 
$env:UV_TOOL_DIR="${this.toolDir}"; 
$env:UV_PYTHON_INSTALL_DIR="${this.pythonDir}"; 
$env:UV_PYTHON_INSTALL_MIRROR="${this.UV_PYTHON_INSTALL_MIRROR || ''}"; 
${this.indexUrl ? `$env:UV_INDEX_URL="${this.indexUrl}";` : ''} 
uv ${command}
`;
    } else {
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