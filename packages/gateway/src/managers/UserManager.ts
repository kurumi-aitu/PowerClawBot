import fs from 'node:fs/promises';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { autoWired } from '@xyxandwxx/autofac';
import {
    IUser,
    IUserManager,
    ILogger,
    IPowerClawConfig,
    powerClawConfigId,
    loggerId
} from '@xyxandwxx/common';
import { hashPassword, verifyPassword } from '../utils/passwordHash.js';

/**
 * 用户数据存储文件结构
 */
interface UsersData {
    users: IUser[];
}

/**
 * 用户管理器实现类
 */
export class UserManager implements IUserManager {
    /**
     * 用户列表（内存缓存）
     */
    public users: IUser[] = [];

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config: IPowerClawConfig | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger: ILogger | undefined;

    /**
     * 操作锁，用于保证线程安全
     */
    private operationLock: Promise<void> = Promise.resolve();

    /**
     * 从磁盘加载用户到内存
     */
    async loadUsersToMemory(): Promise<void> {
        const usersDir = path.join(this.config!.rootDir, 'users');
        const usersFilePath = path.join(usersDir, 'users.json');

        try {
            // 检查用户目录是否存在
            const dirExists = await fs.access(usersDir).then(() => true).catch(() => false);
            if (!dirExists) {
                await fs.mkdir(usersDir, { recursive: true });
                this.logger?.info(`[UserManager] 创建用户目录: ${usersDir}`);
            }

            // 检查 users.json 是否存在
            const fileExists = await fs.access(usersFilePath).then(() => true).catch(() => false);
            if (!fileExists) {
                // 创建默认 admin 用户
                const now = Date.now();
                const adminUser: IUser = {
                    id: uuidv4(),
                    username: 'admin',
                    passwordHash: await hashPassword('123456'),
                    isEnabled: true,
                    role: 'admin',
                    createdAt: now,
                    updatedAt: now
                };
                const data: UsersData = { users: [adminUser] };
                await fs.writeFile(usersFilePath, JSON.stringify(data, null, 2), 'utf-8');
                this.logger?.info(`[UserManager] 创建默认用户文件，已添加 admin 用户: ${usersFilePath}`);
                this.users = [adminUser];
                return;
            }

            // 读取并解析 users.json
            const fileContent = await fs.readFile(usersFilePath, 'utf-8');
            const data: UsersData = JSON.parse(fileContent);

            // 验证数据格式
            if (data.users && Array.isArray(data.users)) {
                this.users = data.users;
                this.logger?.info(`[UserManager] 加载 ${this.users.length} 个用户`);
            } else {
                this.logger?.warn('[UserManager] users.json 格式无效，初始化为空数组');
                this.users = [];
            }
        } catch (error) {
            this.logger?.error('[UserManager] 加载用户失败:', error);
            this.users = [];
        }
    }

    /**
     * 根据用户名获取用户
     * @param username 用户名
     * @returns 用户对象
     * @throws 如果用户不存在
     */
    async getUser(username: string): Promise<IUser | undefined> {
        return this.users.find(u => u.username === username);
    }

    /**
     * 根据 ID 获取用户
     * @param id 用户 ID
     * @returns 用户对象
     * @throws 如果用户不存在
     */
    async getUserById(id: string): Promise<IUser> {
        const user = this.users.find(u => u.id === id);
        if (!user) {
            throw new Error(`User not found by id: ${id}`);
        }
        return user;
    }

    /**
     * 创建新用户
     * @param user 用户信息（不含 id, createdAt, updatedAt）
     * @returns 创建的用户对象
     * @throws 如果用户名已存在
     */
    async createUser(user: Omit<IUser, 'id' | 'createdAt' | 'updatedAt'>): Promise<IUser> {
        return this.withLock(async () => {
            // 检查用户名是否已存在
            const existingUser = this.users.find(u => u.username === user.username);
            if (existingUser) {
                throw new Error(`Username already exists: ${user.username}`);
            }

            // 创建新用户对象
            const now = Date.now();
            const newUser: IUser = {
                id: uuidv4(),
                ...user,
                createdAt: now,
                updatedAt: now
            };

            // 添加到内存
            this.users.push(newUser);

            // 保存到磁盘
            await this.saveUsers();

            this.logger?.info(`[UserManager] 用户已创建: ${newUser.username} (role: ${newUser.role})`);
            return newUser;
        });
    }

    /**
     * 更新用户信息
     * @param user 用户对象
     * @returns 更新后的用户对象
     * @throws 如果用户不存在
     */
    async updateUser(user: IUser): Promise<IUser> {
        return this.withLock(async () => {
            const index = this.users.findIndex(u => u.id === user.id);
            if (index === -1) {
                throw new Error(`User not found by id: ${user.id}`);
            }

            // 更新时间戳
            user.updatedAt = Date.now();

            // 更新内存中的用户
            this.users[index] = user;

            // 保存到磁盘
            await this.saveUsers();

            this.logger?.info(`[UserManager] 用户已更新: ${user.username}`);
            return user;
        });
    }

    /**
     * 删除用户
     * @param username 用户名
     * @throws 如果用户不存在
     */
    async deleteUser(username: string): Promise<void> {
        return this.withLock(async () => {
            const index = this.users.findIndex(u => u.username === username);
            if (index === -1) {
                throw new Error(`User not found: ${username}`);
            }

            // 从内存中删除
            this.users.splice(index, 1);

            // 保存到磁盘
            await this.saveUsers();

            this.logger?.info(`[UserManager] 用户已删除: ${username}`);
        });
    }

    /**
     * 验证密码
     * @param username 用户名
     * @param password 明文密码
     * @returns 是否匹配
     * @throws 如果用户不存在
     */
    async verifyPassword(username: string, password: string): Promise<boolean> {
        const user = await this.getUser(username);
        if (!user) {
            throw new Error(`User not found: ${username}`);
        }
        return verifyPassword(password, user.passwordHash);
    }

    /**
     * 更新密码
     * @param username 用户名
     * @param newPassword 新密码（明文）
     * @throws 如果用户不存在
     */
    async updatePassword(username: string, newPassword: string): Promise<void> {
        return this.withLock(async () => {
            const user = await this.getUser(username);
            if (!user) {
                throw new Error(`User not found: ${username}`);
            }

            // 哈希新密码
            user.passwordHash = await hashPassword(newPassword);
            user.updatedAt = Date.now();

            // 保存到磁盘
            await this.saveUsers();

            this.logger?.info(`[UserManager] 密码已更新: ${username}`);
        });
    }

    /**
     * 保存用户列表到磁盘
     * @private
     */
    private async saveUsers(): Promise<void> {
        const usersDir = path.join(this.config!.rootDir, 'users');
        const usersFilePath = path.join(usersDir, 'users.json');

        const data: UsersData = { users: this.users };
        await fs.writeFile(usersFilePath, JSON.stringify(data, null, 2), 'utf-8');
    }

    /**
     * 使用操作锁执行异步操作，确保线程安全
     * @param fn 要执行的异步函数
     * @returns 函数执行结果
     * @private
     */
    private async withLock<T>(fn: () => Promise<T>): Promise<T> {
        const previousLock = this.operationLock;
        let resolveLock: () => void;
        this.operationLock = new Promise((resolve) => {
            resolveLock = resolve;
        });

        try {
            await previousLock;
            return await fn();
        } finally {
            resolveLock!();
        }
    }
}
