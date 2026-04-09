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
    getCurrentUser: () => api.get<any, ApiResponse<User>>('/users/profile')
};
