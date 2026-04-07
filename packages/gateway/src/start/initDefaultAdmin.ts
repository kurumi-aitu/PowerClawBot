import { standaloneService } from '@xyxandwxx/autofac';
import { userManagerId, IUserManager, ILogger, loggerId } from '@xyxandwxx/common';
import { hashPassword } from '../utils/passwordHash.js';

/**
 * 初始化默认管理员账户
 * 如果 admin 用户不存在，则创建一个默认的管理员账户
 * 用户名: admin
 * 密码: 123456
 */
export async function initDefaultAdmin(): Promise<void> {
    const userManager = standaloneService.get<IUserManager>(userManagerId);
    const logger = standaloneService.get<ILogger>(loggerId);

    try {
        // 检查 admin 是否已存在
        try {
            await userManager?.getUser('admin');
            logger?.info('[Init] 默认管理员账户已存在');
            return;
        } catch {
            // admin 不存在，继续创建
        }

        // 创建默认管理员
        const defaultAdmin = {
            username: 'admin',
            passwordHash: await hashPassword('123456'),
            role: 'admin' as const,
            isEnabled: true
        };

        await userManager?.createUser(defaultAdmin);
        logger?.info('[Init] 默认管理员账户已创建: admin/123456');
        logger?.warn('[Init] ⚠️  请尽快修改默认密码以确保安全！');

    } catch (error) {
        logger?.error('[Init] 创建默认管理员失败:', error);
    }
}
