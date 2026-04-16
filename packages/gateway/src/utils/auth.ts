import jwt from 'jsonwebtoken';
import { IJwtPayload, ITokenResponse } from '@xyxandwxx/common';
import { randomUUID } from 'crypto';

/** JWT 密钥（生产环境应使用环境变量） */
export const JWT_SECRET = process.env.JWT_SECRET || 'power-claw-bot-default-secret-change-in-production';

/** 访问令牌有效期 */
export const ACCESS_TOKEN_EXPIRY = '15h';

/** 刷新令牌有效期 */
export const REFRESH_TOKEN_EXPIRY = '7d';

/**
 * 生成访问令牌
 * @param payload JWT payload（不含 iat 和 exp）
 * @returns JWT token
 */
export function generateAccessToken(payload: Omit<IJwtPayload, 'iat' | 'exp'>): string {
    return jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRY });
}

/**
 * 生成刷新令牌
 * @param payload JWT payload（不含 iat 和 exp）
 * @returns JWT token
 */
export function generateRefreshToken(payload: Omit<IJwtPayload, 'iat' | 'exp'>): string {
    return jwt.sign(payload, JWT_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRY });
}

/**
 * 生成一对 token（访问令牌 + 刷新令牌）
 * @param userId 用户 ID
 * @param username 用户名
 * @param role 用户角色
 * @returns Token 响应对象和 tokenId
 */
export function generateTokenPair(
    userId: string,
    username: string,
    role: 'admin' | 'user' | 'tenant'
): ITokenResponse & { tokenId: string } {
    // 生成唯一的 tokenId（用于单点登录）
    const tokenId = randomUUID();
    const payload = { userId, username, role, tokenId };

    return {
        accessToken: generateAccessToken(payload),
        refreshToken: generateRefreshToken(payload),
        expiresIn: 15 * 60,  // 15分钟，单位：秒
        tokenId
    };
}

/**
 * 验证并解码 JWT token
 * @param token JWT token
 * @returns 解码后的 payload
 * @throws 如果 token 无效或已过期
 */
export function verifyToken(token: string): IJwtPayload {
    return jwt.verify(token, JWT_SECRET) as IJwtPayload;
}

/**
 * 解码 JWT token（不验证签名，用于调试）
 * @param token JWT token
 * @returns 解码后的 payload
 */
export function decodeToken(token: string): IJwtPayload | null {
    return jwt.decode(token) as IJwtPayload | null;
}
