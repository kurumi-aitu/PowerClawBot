import { Router, Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import { standaloneService } from '@xyxandwxx/autofac';
import { userManagerId, IUserManager, ILogger, loggerId } from '@xyxandwxx/common';
import { generateTokenPair, verifyToken } from '../utils/auth.js';
import { hashPassword } from '../utils/passwordHash.js';
import { authenticateToken, requireAdmin } from '../middlewares/authMiddleware.js';
import { tokenBlacklist } from '../services/TokenBlacklist.js';

const router = Router();

/**
 * 用户注册
 * POST /api/users/register
 */
router.post('/register', [
    body('username')
        .isString()
        .trim()
        .isLength({ min: 3, max: 30 })
        .matches(/^[a-zA-Z0-9_-]+$/)
        .withMessage('Username must be 3-30 characters and contain only letters, numbers, underscores, and hyphens'),
    body('password')
        .isString()
        .isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters'),
    body('role')
        .optional()
        .isIn(['admin', 'user', 'tenant'])
        .withMessage('Role must be admin, user, or tenant')
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const { username, password, role = 'user' } = req.body;

        const userManager = standaloneService.get<IUserManager>(userManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        if (!userManager) {
            res.status(500).json({
                success: false,
                error: 'User manager service not available'
            });
            return;
        }

        // 检查用户名是否已存在        
        const existingUser = await userManager.getUser(username);
        if (existingUser) {
            res.status(409).json({
                success: false,
                error: 'Username already exists'
            });
            return;
        }   

        // 创建新用户
        const newUser = await userManager.createUser({
            username,
            passwordHash: await hashPassword(password),
            role,
            isEnabled: true
        });

        if (!newUser) {
            res.status(500).json({
                success: false,
                error: 'Failed to create user'
            });
            return;
        }

        logger?.info(`[UserRoute] User registered: ${username}`);

        // 返回用户信息（不含密码哈希）
        res.status(201).json({
            success: true,
            message: 'User registered successfully',
            data: {
                id: newUser.id,
                username: newUser.username,
                role: newUser.role,
                agent: newUser.agent,
                createdAt: newUser.createdAt
            }
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[UserRoute] Registration error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to register user'
        });
    }
});

/**
 * 用户登录
 * POST /api/users/login
 */
router.post('/login', [
    body('username').isString().trim().notEmpty(),
    body('password').isString().notEmpty()
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const { username, password } = req.body;

        const userManager = standaloneService.get<IUserManager>(userManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        if (!userManager) {
            res.status(500).json({
                success: false,
                error: 'User manager service not available'
            });
            return;
        }

        // 获取用户
        let user;
        try {
            user = await userManager.getUser(username);
        } catch {
            res.status(401).json({
                success: false,
                error: 'Invalid username or password'
            });
            return;
        }

        if (!user) {
            res.status(401).json({
                success: false,
                error: 'Invalid username or password'
            });
            return;
        }

        // 检查用户是否被禁用
        if (!user.isEnabled) {
            res.status(403).json({
                success: false,
                error: 'User account is disabled'
            });
            return;
        }

        // 验证密码
        const isPasswordValid = await userManager.verifyPassword(username, password);
        if (!isPasswordValid) {
            res.status(401).json({
                success: false,
                error: 'Invalid username or password'
            });
            return;
        }

        // 更新最后登录时间
        user.lastLoginAt = Date.now();
        await userManager.updateUser(user);

        // 生成 token
        const tokens = generateTokenPair(user.id, user.username, user.role);

        // 注册 token（单点登录：自动使旧 token 失效）
        tokenBlacklist.registerToken(user.id, tokens.tokenId);

        logger?.info(`[UserRoute] User logged in: ${username}`);

        res.json({
            success: true,
            message: 'Login successful',
            data: {
                user: {
                    id: user.id,
                    username: user.username,
                    role: user.role,
                    agent: user.agent
                },
                ...tokens
            }
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[UserRoute] Login error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to login'
        });
    }
});

/**
 * 租户登录
 * POST /api/users/tenant-login
 * 如果租户不存在，自动创建租户账号
 */
router.post('/tenant-login', [
    body('tenantName')
        .isString()
        .trim()
        .isLength({ min: 3, max: 30 })
        .matches(/^[a-zA-Z0-9_-]+$/)
        .withMessage('Tenant name must be 3-30 characters and contain only letters, numbers, underscores, and hyphens'),
    body('tenantSecret')
        .isString()
        .notEmpty()
        .withMessage('Tenant secret is required')
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const { tenantName, tenantSecret } = req.body;

        const userManager = standaloneService.get<IUserManager>(userManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        if (!userManager) {
            res.status(500).json({
                success: false,
                error: 'User manager service not available'
            });
            return;
        }

        let tenant;

        try {
            // 尝试获取已存在的租户
            tenant = await userManager.getUser(tenantName);

            if (!tenant) {
                throw new Error('User not found');
            }

            // 验证租户角色
            if (tenant.role !== 'tenant') {
                res.status(403).json({
                    success: false,
                    error: 'User is not a tenant'
                });
                return;
            }

            // 检查租户是否被禁用
            if (!tenant.isEnabled) {
                res.status(403).json({
                    success: false,
                    error: 'Tenant account is disabled'
                });
                return;
            }

            // 验证密码
            const isPasswordValid = await userManager.verifyPassword(tenantName, tenantSecret);
            if (!isPasswordValid) {
                res.status(401).json({
                    success: false,
                    error: 'Invalid tenant credentials'
                });
                return;
            }

        } catch (error) {
            // 只有"用户不存在"错误才自动创建租户，其他错误直接抛出
            if (error instanceof Error && error.message === 'User not found') {
                logger?.info(`[UserRoute] Creating new tenant: ${tenantName}`);

                tenant = await userManager.createUser({
                    username: tenantName,
                    passwordHash: await hashPassword(tenantSecret),
                    role: 'tenant',
                    isEnabled: true
                });

                if (!tenant) {
                    res.status(500).json({
                        success: false,
                        error: 'Failed to create tenant'
                    });
                    return;
                }
            } else {
                throw error;
            }
        }

        // 更新最后登录时间
        tenant.lastLoginAt = Date.now();
        await userManager.updateUser(tenant);

        // 生成 token
        const tokens = generateTokenPair(tenant.id, tenant.username, tenant.role);

        // 注册 token（单点登录：自动使旧 token 失效）
        tokenBlacklist.registerToken(tenant.id, tokens.tokenId);

        logger?.info(`[UserRoute] Tenant logged in: ${tenantName}`);

        res.json({
            success: true,
            message: 'Tenant login successful',
            data: {
                user: {
                    id: tenant.id,
                    username: tenant.username,
                    role: tenant.role,
                    agent: tenant.agent
                },
                ...tokens
            }
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[UserRoute] Tenant login error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to login tenant'
        });
    }
});

/**
 * 刷新访问令牌
 * POST /api/users/refresh
 */
router.post('/refresh', [
    body('refreshToken').isString().notEmpty()
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const { refreshToken } = req.body;

        // 验证 refresh token
        const payload = verifyToken(refreshToken);

        // 生成新的 token 对
        const tokens = generateTokenPair(payload.userId, payload.username, payload.role);

        // 将新 token 注册到黑名单服务，确保 SSO 一致性
        tokenBlacklist.registerToken(payload.userId, tokens.tokenId);

        res.json({
            success: true,
            message: 'Token refreshed successfully',
            data: tokens
        });

    } catch (error) {
        res.status(403).json({
            success: false,
            error: 'Invalid or expired refresh token'
        });
    }
});

/**
 * 退出登录
 * POST /api/users/logout
 * 注意：JWT 是无状态的，客户端只需删除本地 token 即可
 * 此端点主要用于日志记录，不强制要求有效 token（因为 token 可能已过期）
 */
router.post('/logout', async (req: Request, res: Response) => {
    const logger = standaloneService.get<ILogger>(loggerId);

    // 尝试验证 token 用于日志记录，但不阻止 logout
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    let username = 'unknown';
    if (token) {
        try {
            const { verifyToken } = await import('../utils/auth.js');
            const payload = verifyToken(token);
            username = payload.username;
        } catch (error) {
            // Token 无效或过期，但仍然允许 logout
            logger?.info('[UserRoute] Logout with invalid/expired token');
        }
    }

    logger?.info(`[UserRoute] User logged out: ${username}`);

    res.json({
        success: true,
        message: 'Logout successful'
    });
});

/**
 * 获取当前用户信息
 * GET /api/users/me
 */
router.get('/me', authenticateToken, async (req: Request, res: Response) => {
    try {
        const userManager = standaloneService.get<IUserManager>(userManagerId);

        if (!userManager) {
            res.status(500).json({
                success: false,
                error: 'User manager service not available'
            });
            return;
        }

        const user = await userManager.getUserById(req.user!.userId);

        if (!user) {
            res.status(404).json({
                success: false,
                error: 'User not found'
            });
            return;
        }

        res.json({
            success: true,
            data: {
                id: user.id,
                username: user.username,
                role: user.role,
                agent: user.agent,
                isEnabled: user.isEnabled,
                createdAt: user.createdAt,
                lastLoginAt: user.lastLoginAt
            }
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[UserRoute] Get user info error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get user information'
        });
    }
});

/**
 * 更新当前用户信息
 * PUT /api/users/me
 */
router.put('/me', authenticateToken, [
    body('password')
        .optional()
        .isString()
        .isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters')
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const { password } = req.body;

        const userManager = standaloneService.get<IUserManager>(userManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        if (!userManager) {
            res.status(500).json({
                success: false,
                error: 'User manager service not available'
            });
            return;
        }

        const user = await userManager.getUserById(req.user!.userId);

        if (!user) {
            res.status(404).json({
                success: false,
                error: 'User not found'
            });
            return;
        }

        // 更新密码
        if (password) {
            await userManager.updatePassword(user.username, password);
            logger?.info(`[UserRoute] Password updated: ${user.username}`);
        }

        res.json({
            success: true,
            message: 'User information updated successfully'
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[UserRoute] Update user info error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update user information'
        });
    }
});

/**
 * 注销当前用户
 * DELETE /api/users/me
 */
router.delete('/me', authenticateToken, async (req: Request, res: Response) => {
    try {
        const userManager = standaloneService.get<IUserManager>(userManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        if (!userManager) {
            res.status(500).json({
                success: false,
                error: 'User manager service not available'
            });
            return;
        }

        // 防止删除最后一个管理员
        if (req.user!.role === 'admin') {
            const allUsers = userManager.users;
            const adminCount = allUsers.filter(u => u.role === 'admin' && u.isEnabled).length;

            if (adminCount <= 1) {
                res.status(403).json({
                    success: false,
                    error: 'Cannot delete the last admin account'
                });
                return;
            }
        }

        await userManager.deleteUser(req.user!.username);

        logger?.info(`[UserRoute] User deleted: ${req.user!.username}`);

        res.json({
            success: true,
            message: 'User account deleted successfully'
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[UserRoute] Delete user error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete user account'
        });
    }
});

/**
 * 获取所有用户列表（管理员权限）
 * GET /api/users
 */
router.get('/', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
    try {
        const userManager = standaloneService.get<IUserManager>(userManagerId);

        if (!userManager) {
            res.status(500).json({
                success: false,
                error: 'User manager service not available'
            });
            return;
        }

        const users = userManager.users.map(u => ({
            id: u.id,
            username: u.username,
            role: u.role,
            isEnabled: u.isEnabled,
            agent: u.agent,
            createdAt: u.createdAt,
            lastLoginAt: u.lastLoginAt
        }));

        res.json({
            success: true,
            data: users
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[UserRoute] Get all users error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get users'
        });
    }
});

/**
 * 更新用户的Agent绑定（管理员权限）
 * PUT /api/users/:userId/agent
 */
router.put('/:userId/agent', authenticateToken, requireAdmin, [
    body('agent')
        .optional()
        .isString()
        .withMessage('Agent must be a string')
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const userIdParam = req.params.userId;
        const userId = Array.isArray(userIdParam) ? userIdParam[0] : userIdParam;
        const { agent } = req.body;

        const userManager = standaloneService.get<IUserManager>(userManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        if (!userManager) {
            res.status(500).json({
                success: false,
                error: 'User manager service not available'
            });
            return;
        }

        // 获取用户
        let user;
        try {
            user = await userManager.getUserById(userId);
        } catch {
            res.status(404).json({
                success: false,
                error: 'User not found'
            });
            return;
        }

        if (!user) {
            res.status(404).json({
                success: false,
                error: 'User not found'
            });
            return;
        }

        // 更新agent字段
        user.agent = agent || undefined;
        await userManager.updateUser(user);

        logger?.info(`[UserRoute] Updated agent for user ${user.username}: ${agent || 'none'}`);

        res.json({
            success: true,
            message: 'User agent updated successfully',
            data: {
                id: user.id,
                username: user.username,
                role: user.role,
                agent: user.agent
            }
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[UserRoute] Update user agent error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update user agent'
        });
    }
});

export default router;
