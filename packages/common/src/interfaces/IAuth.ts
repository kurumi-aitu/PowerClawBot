/**
 * JWT Payload 结构
 */
export interface IJwtPayload {
    /** 用户 ID */
    userId: string;
    /** 用户名 */
    username: string;
    /** 用户角色 */
    role: 'admin' | 'user' | 'tenant';
    /** Token 唯一 ID（用于单点登录） */
    tokenId?: string;
    /** 签发时间 (issued at) */
    iat: number;
    /** 过期时间 (expiration time) */
    exp: number;
}

/**
 * Token 响应结构
 */
export interface ITokenResponse {
    /** 短期访问令牌（15分钟） */
    accessToken: string;
    /** 长期刷新令牌（7天） */
    refreshToken: string;
    /** 访问令牌过期秒数 */
    expiresIn: number;
}
