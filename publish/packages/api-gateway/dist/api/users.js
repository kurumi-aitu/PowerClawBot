import { getApiInstance } from '../client.js';
export const usersApi = {
    /**
     * 用户注册
     * @param data 注册信息
     * @returns 用户信息
     */
    register: (data) => getApiInstance().post('/users/register', data),
    /**
     * 用户登录
     * @param data 登录信息
     * @returns 用户信息和token
     */
    login: (data) => getApiInstance().post('/users/login', data),
    /**
     * 用户登出
     * @returns 成功消息
     */
    logout: () => getApiInstance().post('/users/logout'),
    /**
     * 刷新访问令牌
     * @param data 刷新token
     * @returns 新的token
     */
    refreshToken: (data) => getApiInstance().post('/users/refresh', data),
    /**
     * 获取当前用户信息
     * @returns 用户信息
     */
    getCurrentUser: () => getApiInstance().get('/users/me'),
    /**
     * 租户登录
     * @param data 租户登录信息
     * @returns 租户信息和token
     */
    tenantLogin: (data) => getApiInstance().post('/users/tenant-login', data),
    /**
     * 获取所有用户（管理员权限）
     * @returns 用户列表
     */
    getAllUsers: () => getApiInstance().get('/users'),
    /**
     * 更新用户Agent绑定（管理员权限）
     * @param userId 用户ID
     * @param data Agent信息
     * @returns 更新后的用户信息
     */
    updateUserAgent: (userId, data) => getApiInstance().put(`/users/${userId}/agent`, data)
};
