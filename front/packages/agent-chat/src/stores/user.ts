import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { usersApi } from '@xyxandwxx/api-gateway/api'
import type { User, LoginRequest, RegisterRequest, TenantLoginRequest } from '@xyxandwxx/api-gateway';
import { getTokenStorageConfig, setAccessToken, clearAccessToken, setRefreshToken, clearRefreshToken } from '../config.js';

export const useUserStore = defineStore('user', () => {
    // 获取 Token 存储配置
    const getTokenKeys = () => {
        const config = getTokenStorageConfig();
        return {
            accessTokenKey: config.accessTokenKey,
            refreshTokenKey: config.refreshTokenKey,
            userInfoKey: config.userInfoKey
        };
    };
    // 状态
    const user = ref<User | null>(null);
    const accessToken = ref<string | null>(null);
    const isLoading = ref(false);

    // 计算属性
    const isLoggedIn = computed(() => !!accessToken.value && !!user.value);
    const isAdmin = computed(() => user.value?.role === 'admin');
    const isTenant = computed(() => user.value?.role === 'tenant');

    /**
     * 从本地存储初始化
     */
    const initFromStorage = () => {
        try {
            const keys = getTokenKeys();
            const storedAccessToken = localStorage.getItem(keys.accessTokenKey);
            const storedRefreshToken = localStorage.getItem(keys.refreshTokenKey);
            const storedUser = localStorage.getItem(keys.userInfoKey);

            if (storedAccessToken && storedUser) {
                accessToken.value = storedAccessToken;
                user.value = JSON.parse(storedUser);
                // 同步到全局配置，使请求拦截器立即生效
                setAccessToken(storedAccessToken);
                if (storedRefreshToken) {
                    setRefreshToken(storedRefreshToken);
                }
            }
        } catch (error) {
            console.error('Failed to init from storage:', error);
            clearStorage();
        }
    };

    /**
     * 保存到本地存储
     */
    const saveToStorage = (refreshTokenValue?: string) => {
        if (accessToken.value && user.value) {
            const keys = getTokenKeys();
            localStorage.setItem(keys.accessTokenKey, accessToken.value);
            localStorage.setItem(keys.userInfoKey, JSON.stringify(user.value));
            if (refreshTokenValue) {
                localStorage.setItem(keys.refreshTokenKey, refreshTokenValue);
            }
        }
    };

    /**
     * 清除本地存储
     */
    const clearStorage = () => {
        const keys = getTokenKeys();
        localStorage.removeItem(keys.accessTokenKey);
        localStorage.removeItem(keys.refreshTokenKey);
        localStorage.removeItem(keys.userInfoKey);
    };

    /**
     * 用户注册
     */
    const register = async (data: RegisterRequest) => {
        try {
            isLoading.value = true;
            const response = await usersApi.register(data);
            if (response.success) {
                return response.data;
            }
            throw new Error(response.error || 'Registration failed');
        } finally {
            isLoading.value = false;
        }
    };

    /**
     * 用户登录
     */
    const login = async (data: LoginRequest) => {
        try {
            isLoading.value = true;
            const response = await usersApi.login(data);

            if (response.success && response.data) {
                user.value = response.data.user;
                accessToken.value = response.data.accessToken;
                saveToStorage(response.data.refreshToken);
                // 同步到全局配置，使请求拦截器立即生效
                setAccessToken(response.data.accessToken);
                setRefreshToken(response.data.refreshToken);
                return response.data;
            }
            throw new Error(response.error || 'Login failed');
        } finally {
            isLoading.value = false;
        }
    };

    /**
     * 租户登录
     */
    const tenantLogin = async (data: TenantLoginRequest) => {
        try {
            isLoading.value = true;
            const response = await usersApi.tenantLogin(data);

            if (response.success && response.data) {
                user.value = response.data.user;
                accessToken.value = response.data.accessToken;
                saveToStorage(response.data.refreshToken);
                // 同步到全局配置，使请求拦截器立即生效
                setAccessToken(response.data.accessToken);
                setRefreshToken(response.data.refreshToken);
                return response.data;
            }
            console.error('Tenant login failed:', response);
            throw new Error(response.error || 'Tenant login failed');
        } finally {
            isLoading.value = false;
        }
    };

    /**
     * 用户登出
     */
    const logout = async () => {
        try {
            isLoading.value = true;
            // 调用后端登出接口
            await usersApi.logout();
        } catch (error) {
            console.error('Logout error:', error);
        } finally {
            // 无论后端是否成功，都清除前端状态
            user.value = null;
            accessToken.value = null;
            clearStorage();
            // 清除全局配置中的 token
            clearAccessToken();
            clearRefreshToken();
            isLoading.value = false;
        }
    };

    /**
     * 刷新访问令牌
     * 使用存储的 refreshToken 向后端申请新的 accessToken
     * 失败时自动登出
     */
    const refresh = async () => {
        const keys = getTokenKeys();
        const storedRefreshToken = localStorage.getItem(keys.refreshTokenKey);

        if (!storedRefreshToken) {
            await logout();
            throw new Error('无可用的刷新令牌，请重新登录');
        }

        try {
            isLoading.value = true;
            const response = await usersApi.refreshToken({ refreshToken: storedRefreshToken });

            if (response.success && response.data) {
                accessToken.value = response.data.accessToken;
                saveToStorage(response.data.refreshToken);
                setAccessToken(response.data.accessToken);
                setRefreshToken(response.data.refreshToken);
                return response.data;
            }
            throw new Error(response.error || '刷新令牌失败');
        } catch (error) {
            console.error('Token refresh failed:', error);
            // 刷新失败，清除登录状态
            await logout();
            throw new Error('登录已过期，请重新登录');
        } finally {
            isLoading.value = false;
        }
    };

    /**
     * 获取当前用户信息
     */
    const fetchCurrentUser = async () => {
        try {
            isLoading.value = true;
            const response = await usersApi.getCurrentUser();

            if (response.success && response.data) {
                user.value = response.data;
                saveToStorage();
                return response.data;
            }
            throw new Error(response.error || 'Failed to fetch user info');
        } finally {
            isLoading.value = false;
        }
    };

    // 初始化时从本地存储恢复状态
    initFromStorage();

    return {
        // 状态
        user,
        accessToken,
        isLoading,
        // 计算属性
        isLoggedIn,
        isAdmin,
        isTenant,
        // 方法
        register,
        login,
        tenantLogin,
        logout,
        refresh,
        fetchCurrentUser,
        initFromStorage
    };
});
