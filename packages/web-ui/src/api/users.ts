import api, { type ApiResponse } from './index.js';

/**
 * 用户信息
 */
export interface User {
    id: string;
    username: string;
    role: 'admin' | 'user' | 'tenant';
    agent?: string;
    createdAt?: number;
    lastLoginAt?: number;
}

/**
 * 登录请求
 */
export interface LoginRequest {
    username: string;
    password: string;
}

/**
 * 登录响应
 */
export interface LoginResponse {
    user: User;
    accessToken: string;
    refreshToken: string;
}

/**
 * 注册请求
 */
export interface RegisterRequest {
    username: string;
    password: string;
    role?: 'admin' | 'user' | 'tenant';
}

/**
 * 注册响应
 */
export interface RegisterResponse {
    id: string;
    username: string;
    role: string;
    createdAt: number;
}

/**
 * 刷新token请求
 */
export interface RefreshTokenRequest {
    refreshToken: string;
}

/**
 * 刷新token响应
 */
export interface RefreshTokenResponse {
    accessToken: string;
    refreshToken: string;
}

/**
 * 租户登录请求
 */
export interface TenantLoginRequest {
    tenantName: string;
    tenantSecret: string;
}

/**
 * 用户列表项
 */
export interface UserListItem {
    id: string;
    username: string;
    role: 'admin' | 'user' | 'tenant';
    isEnabled: boolean;
    agent?: string;
    createdAt: number;
    lastLoginAt?: number;
}

/**
 * 更新用户Agent请求
 */
export interface UpdateUserAgentRequest {
    agent?: string;
}

export const usersApi = {
    /**
     * 用户注册
     * @param data 注册信息
     * @returns 用户信息
     */
    register: (data: RegisterRequest) =>
        api.post<any, ApiResponse<RegisterResponse>>('/users/register', data),

    /**
     * 用户登录
     * @param data 登录信息
     * @returns 用户信息和token
     */
    login: (data: LoginRequest) =>
        api.post<any, ApiResponse<LoginResponse>>('/users/login', data),

    /**
     * 用户登出
     * @returns 成功消息
     */
    logout: () => api.post<any, ApiResponse<{ message: string }>>('/users/logout'),

    /**
     * 刷新访问令牌
     * @param data 刷新token
     * @returns 新的token
     */
    refreshToken: (data: RefreshTokenRequest) =>
        api.post<any, ApiResponse<RefreshTokenResponse>>('/users/refresh', data),

    /**
     * 获取当前用户信息
     * @returns 用户信息
     */
    getCurrentUser: () => api.get<any, ApiResponse<User>>('/users/me'),

    /**
     * 租户登录
     * @param data 租户登录信息
     * @returns 租户信息和token
     */
    tenantLogin: (data: TenantLoginRequest) =>
        api.post<any, ApiResponse<LoginResponse>>('/users/tenant-login', data),

    /**
     * 获取所有用户（管理员权限）
     * @returns 用户列表
     */
    getAllUsers: () =>
        api.get<any, ApiResponse<UserListItem[]>>('/users'),

    /**
     * 更新用户Agent绑定（管理员权限）
     * @param userId 用户ID
     * @param data Agent信息
     * @returns 更新后的用户信息
     */
    updateUserAgent: (userId: string, data: UpdateUserAgentRequest) =>
        api.put<any, ApiResponse<UserListItem>>(`/users/${userId}/agent`, data)
};
