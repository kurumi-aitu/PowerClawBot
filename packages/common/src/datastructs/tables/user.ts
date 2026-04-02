/**
 * 用户表结构
 */
export interface User {
    /**
     * 用户ID
     */
    id?: number;
    /**
     * 用户名
     */
    username: string;
    /**
     * 邮箱
     */
    email: string;
    /**
     * 密码
     */
    password: string;
    /**
     * 创建时间
     */
    created_at?: string;
    /**
     * 更新时间
     */
    updated_at?: string;
    /**
     * 角色
     */
    role: string;
}
