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

