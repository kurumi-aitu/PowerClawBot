import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Token 黑名单服务
 * 用于实现单点登录（SSO），确保同一用户只能有一个有效的登录会话
 * 同时支持将有效 token 持久化到本地文件，避免服务重启后 token 失效
 */
export class TokenBlacklist {
    /**
     * 存储每个用户当前有效的 tokenId
     * userId -> tokenId
     */
    private validTokens: Map<string, string> = new Map();

    /**
     * token 文件存储目录
     */
    private tokensDir: string | undefined;

    /**
     * token 文件完整路径
     */
    private tokensFilePath: string | undefined;

    /**
     * 文件写入锁，保证并发安全
     */
    private writeLock: Promise<void> = Promise.resolve();

    /**
     * 是否已初始化
     */
    private initialized: boolean = false;

    /**
     * 初始化持久化目录并加载已有数据
     * @param rootDir 应用根目录
     */
    public async initialize(rootDir: string): Promise<void> {
        if (this.initialized) {
            return;
        }
        this.tokensDir = path.join(rootDir, 'tokens');
        this.tokensFilePath = path.join(this.tokensDir, 'tokens.json');
        this.initialized = true;
        await this.loadFromFile();
    }

    /**
     * 从磁盘加载已持久化的 token 数据
     */
    private async loadFromFile(): Promise<void> {
        if (!this.tokensFilePath || !this.tokensDir) {
            return;
        }
        try {
            const dirExists = await fs.access(this.tokensDir).then(() => true).catch(() => false);
            if (!dirExists) {
                await fs.mkdir(this.tokensDir, { recursive: true });
            }

            const fileExists = await fs.access(this.tokensFilePath).then(() => true).catch(() => false);
            if (!fileExists) {
                await this.saveToFile();
                return;
            }

            const content = await fs.readFile(this.tokensFilePath, 'utf-8');
            const parsed = JSON.parse(content) as Record<string, string>;
            this.validTokens = new Map(Object.entries(parsed));
        } catch (error) {
            // 加载失败时保持空 Map，避免阻塞服务启动
            this.validTokens = new Map();
        }
    }

    /**
     * 将当前有效 token 数据持久化到磁盘
     */
    private async saveToFile(): Promise<void> {
        if (!this.tokensFilePath) {
            return;
        }
        const release = await this.acquireLock();
        try {
            const data = Object.fromEntries(this.validTokens);
            await fs.writeFile(this.tokensFilePath, JSON.stringify(data, null, 2), 'utf-8');
        } finally {
            release();
        }
    }

    /**
     * 获取文件写入锁
     */
    private async acquireLock(): Promise<() => void> {
        let release: () => void;
        const newLock = new Promise<void>((resolve) => {
            release = resolve;
        });
        const previousLock = this.writeLock;
        this.writeLock = previousLock.then(() => newLock);
        await previousLock;
        return release!;
    }

    /**
     * 注册新的 token，同时使该用户的旧 token 失效
     * @param userId 用户 ID
     * @param tokenId 新 token 的唯一 ID
     */
    public registerToken(userId: string, tokenId: string): void {
        this.validTokens.set(userId, tokenId);
        this.saveToFile().catch(() => {
            // 忽略异步保存错误，不影响主流程
        });
    }

    /**
     * 检查 token 是否有效
     * @param userId 用户 ID
     * @param tokenId token 的唯一 ID
     * @returns 如果 token 有效返回 true，否则返回 false
     */
    public isTokenValid(userId: string, tokenId: string): boolean {
        const validTokenId = this.validTokens.get(userId);
        return validTokenId === tokenId;
    }

    /**
     * 撤销用户的所有 token
     * @param userId 用户 ID
     */
    public revokeAllTokens(userId: string): void {
        this.validTokens.delete(userId);
        this.saveToFile().catch(() => {
            // 忽略异步保存错误
        });
    }

    /**
     * 清理过期的 token（可选，用于定期维护）
     * 由于我们只存储最新的 tokenId，这个方法主要用于未来扩展
     */
    public cleanup(): void {
        // 目前不需要额外清理，因为 Map 会自动管理内存
        // 未来可以添加基于时间的清理逻辑
    }

    /**
     * 获取当前有效 token 的数量（用于监控）
     */
    public getActiveTokenCount(): number {
        return this.validTokens.size;
    }
}

// 创建单例实例
export const tokenBlacklist = new TokenBlacklist();
