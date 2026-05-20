/**
 * 用户接口
 */
export interface IUser {
    /** 用户唯一标识符 (UUID) */
    id: string;
    /** 用户名（唯一） */
    username: string;
    /** bcrypt 哈希后的密码 */
    passwordHash: string;
    /** 用户角色 */
    role: 'admin' | 'user' | 'tenant';
    /** 创建时间戳 */
    createdAt: number;
    /** 更新时间戳 */
    updatedAt: number;
    /** 是否启用 */
    isEnabled: boolean;
    /** 最后登录时间戳 */
    lastLoginAt?: number;
    /** 绑定的入口Agent名称（可选） */
    agent?: string;
}

/**
 * 用户管理器接口
 */
export interface IUserManager {
    /** 用户列表 */
    users: IUser[];

    /** 从磁盘加载用户到内存 */
    loadUsersToMemory(): Promise<void>;

    /** 根据用户名获取用户 */
    getUser(username: string): Promise<IUser | undefined>;

    /** 根据 ID 获取用户 */
    getUserById(id: string): Promise<IUser>;

    /** 创建新用户 */
    createUser(user: Omit<IUser, 'id' | 'createdAt' | 'updatedAt'>): Promise<IUser>;

    /** 更新用户信息 */
    updateUser(user: IUser): Promise<IUser>;

    /** 删除用户 */
    deleteUser(username: string): Promise<void>;

    /** 验证密码 */
    verifyPassword(username: string, password: string): Promise<boolean>;

    /** 更新密码 */
    updatePassword(username: string, newPassword: string): Promise<void>;
}
