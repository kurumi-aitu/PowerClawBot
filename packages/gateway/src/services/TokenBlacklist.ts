/**
 * Token 黑名单服务
 * 用于实现单点登录（SSO），确保同一用户只能有一个有效的登录会话
 */
export class TokenBlacklist {
    /**
     * 存储每个用户当前有效的 tokenId
     * userId -> tokenId
     */
    private validTokens: Map<string, string> = new Map();

    /**
     * 注册新的 token，同时使该用户的旧 token 失效
     * @param userId 用户 ID
     * @param tokenId 新 token 的唯一 ID
     */
    public registerToken(userId: string, tokenId: string): void {
        // 设置新的 tokenId，自动替换旧的
        this.validTokens.set(userId, tokenId);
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
