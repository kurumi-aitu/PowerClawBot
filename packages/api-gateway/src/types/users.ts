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
