import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { usersApi } from '@xyxandwxx/api-gateway/api';
import type { User, LoginRequest, TenantLoginRequest } from '@xyxandwxx/api-gateway';
import { setToken as setConfigToken, clearToken as clearConfigToken, registerTokenExpiredHandler, TOKEN_KEY_DEFAULT } from '../config.js';
import type { AuthErrorCode } from './chat.js';

/** 用户信息的 localStorage key */
const USER_INFO_KEY = 'tenant_user_info';

/** Token 异常回调类型 */
export type TokenExpiredCallback = (code: AuthErrorCode, message: string) => void;

export const useUserStore = defineStore('user', () => {
    // ==================== 状态 ====================

    const user = ref<User | null>(null);
    const token = ref<string | null>(null);
    const isLoading = ref(false);

    /** 是否已登录：user 存在即为已登录 */
    const isLoggedIn = computed(() => !!user.value);
    /** 是否管理员 */
    const isAdmin = computed(() => user.value?.role === 'admin');
    /** 是否租户 */
    const isTenant = computed(() => user.value?.role === 'tenant');

    // ==================== 内部变量 ====================

    /** token 的 localStorage key，可通过 setTokenStorageKey 修改 */
    let tokenStorageKey = TOKEN_KEY_DEFAULT;

    /** token 异常回调（登录过期时通知宿主） */
    let onTokenExpiredCallback: TokenExpiredCallback | null = null;

    // ==================== 内部方法 ====================

    /**
     * 同步 token 到 config 模块
     * 使 axios 拦截器立即生效
     */
    const syncToConfig = (t: string) => {
        setConfigToken(t);
    };

    /**
     * 保存用户信息到 localStorage
     */
    const saveUserToStorage = (userInfo: User) => {
        try {
            localStorage.setItem(USER_INFO_KEY, JSON.stringify(userInfo));
        } catch (e) {
            console.error('[UserStore] 保存用户信息到 localStorage 失败:', e);
        }
    };

    /**
     * 从 localStorage 读取用户信息
     */
    const loadUserFromStorage = (): User | null => {
        try {
            const stored = localStorage.getItem(USER_INFO_KEY);
            if (stored) {
                return JSON.parse(stored) as User;
            }
        } catch (e) {
            console.error('[UserStore] 从 localStorage 读取用户信息失败:', e);
        }
        return null;
    };

    /**
     * 执行登出（清除本地状态，不调用后端）
     */
    const clearAuth = () => {
        user.value = null;
        token.value = null;
        localStorage.removeItem(tokenStorageKey);
        localStorage.removeItem(USER_INFO_KEY);
        clearConfigToken();
    };

    /**
     * 触发 token 异常回调（供 config.ts 和 chatStore 调用）
     */
    const triggerTokenExpired = (code: AuthErrorCode, message: string) => {
        clearAuth();
        onTokenExpiredCallback?.(code, message);
    };

    // ==================== 公开方法 ====================

    /**
     * 设置 token 异常回调
     * 当 init() 的 /me 请求返回 token 失效、HTTP 拦截器捕获 401/403、
     * 或 WebSocket 认证失败时触发
     * @param callback 回调函数，接收错误码和错误信息
     */
    const setOnTokenExpiredCallback = (callback: TokenExpiredCallback) => {
        onTokenExpiredCallback = callback;
    };

    /**
     * 初始化（同步）
     * 1. 注册 config 层的 token 异常处理器
     * 2. 从 localStorage 恢复 token 和用户信息
     * 3. 无 token 或无用户信息则保持未登录状态
     *
     * @param params 可选参数
     * @param params.token 直接传入 token（优先级最高）
     */
    const init = (params?: { token?: string }) => {
        // 注册 config 层的 token 异常处理器（axios 拦截器 401/403 时触发）
        registerTokenExpiredHandler(() => {
            triggerTokenExpired('TOKEN_EXPIRED', '登录已过期');
        });

        // 1. 确定 token 来源
        let resolvedToken = params?.token || null;
        if (!resolvedToken) {
            resolvedToken = localStorage.getItem(tokenStorageKey);
        }

        if (!resolvedToken) {
            // 无 token，保持未登录
            return;
        }

        // 2. 有 token，设置到内存和 config
        token.value = resolvedToken;
        syncToConfig(resolvedToken);
        localStorage.setItem(tokenStorageKey, resolvedToken);

        // 3. 从 localStorage 恢复用户信息
        const cachedUser = loadUserFromStorage();
        if (cachedUser) {
            user.value = cachedUser;
        }
        // 无缓存用户信息时，保持未登录状态（等待 login/tenantLogin 设置）
    };

    /**
     * 用户登录（传统账密登录）
     * 成功后直接保存 user + token 到内存和 localStorage
     */
    const login = async (data: LoginRequest) => {
        try {
            isLoading.value = true;
            const response = await usersApi.login(data);

            if (response.success && response.data) {
                user.value = response.data.user;
                token.value = response.data.accessToken;
                syncToConfig(response.data.accessToken);
                localStorage.setItem(tokenStorageKey, response.data.accessToken);
                // 保存用户信息到 localStorage
                saveUserToStorage(response.data.user);
                return response.data;
            }
            throw new Error(response.error || '登录失败');
        } finally {
            isLoading.value = false;
        }
    };

    /**
     * 租户登录
     * token 通过请求头 Authorization 传递（需提前设置），成功后保存 user 到内存和 localStorage
     */
    const tenantLogin = async (data: TenantLoginRequest) => {
        try {
            isLoading.value = true;
            const response = await usersApi.tenantLogin(data);

            if (response.success && response.data) {
                user.value = response.data;
                // 保存用户信息到 localStorage
                saveUserToStorage(response.data);
                return response.data;
            }
            throw new Error(response.error || '租户登录失败');
        } finally {
            isLoading.value = false;
        }
    };

    /**
     * 登出
     * 清除本地状态并通知后端（后端失败不影响本地清除）
     */
    const logout = async () => {
        clearAuth();

        // 通知后端（尽力而为，失败不影响本地状态）
        try {
            await usersApi.logout();
        } catch {
            // 忽略后端错误
        }
    };

    /**
     * 设置 token 的 localStorage key
     * 需要在 init() 之前调用
     * @param key localStorage key
     */
    const setTokenStorageKey = (key: string) => {
        tokenStorageKey = key;
    };

    /**
     * 手动设置 token（供宿主在运行时更新 token）
     * @param newToken 新的 token
     */
    const setToken = (newToken: string) => {
        token.value = newToken;
        syncToConfig(newToken);
        localStorage.setItem(tokenStorageKey, newToken);
    };

    return {
        // 状态
        user,
        token,
        isLoading,
        // 计算属性
        isLoggedIn,
        isAdmin,
        isTenant,
        // 方法
        init,
        login,
        tenantLogin,
        logout,
        setToken,
        setTokenStorageKey,
        setOnTokenExpiredCallback,
        /** 内部方法：触发 token 异常（供 chatStore 调用） */
        triggerTokenExpired,
    };
});
