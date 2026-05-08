import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/auth.js';
import { tokenBlacklist } from '../services/TokenBlacklist.js';

// 扩展 Express Request 类型，添加 user 属性
declare global {
    namespace Express {
        interface Request {
            user?: {
                userId: string;
                username: string;
                role: 'admin' | 'user' | 'tenant';
            };
        }
    }
}

/**
 * JWT 认证中间件
 * 验证 Authorization header 中的 Bearer token
 * 成功后将用户信息附加到 req.user
 */
export function authenticateToken(req: Request, res: Response, next: NextFunction): void {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // 格式: Bearer TOKEN

    if (!token) {
        res.status(401).json({
            success: false,
            error: 'Access token required'
        });
        return;
    }

    try {
        const payload = verifyToken(token);

        // 检查 token 是否在黑名单中（单点登录验证）
        if (payload.tokenId && !tokenBlacklist.isTokenValid(payload.userId, payload.tokenId)) {
            res.status(401).json({
                success: false,
                error: 'Token has been invalidated. Please login again.'
            });
            return;
        }

        req.user = {
            userId: payload.userId,
            username: payload.username,
            role: payload.role
        };
        next();
    } catch (error) {
        res.status(403).json({
            success: false,
            error: 'Invalid or expired token'
        });
    }
}

/**
 * 管理员权限验证中间件
 * 必须先使用 authenticateToken 中间件
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
    if (req.user?.role !== 'admin') {
        res.status(403).json({
            success: false,
            error: 'Admin privileges required'
        });
        return;
    }
    next();
}
