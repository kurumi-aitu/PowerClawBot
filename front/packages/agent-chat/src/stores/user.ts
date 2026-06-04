import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { usersApi } from '@xyxandwxx/api-gateway/api'
import type { User, LoginRequest, RegisterRequest, TenantLoginRequest } from '@xyxandwxx/api-gateway';
import { getTokenStorageConfig, setAccessToken, clearAccessToken } from '../config.js';

export const useUserStore = defineStore('user', () => {
    // 获取 Token 存储配置
    const getTokenKeys = () => {
        const config = getTokenStorageConfig();
        return {
            accessTokenKey: config.accessTokenKey,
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
            const storedUser = localStorage.getItem(keys.userInfoKey);

            if (storedAccessToken && storedUser) {
                accessToken.value = storedAccessToken;
                user.value = JSON.parse(storedUser);
                // 同步到全局配置，使请求拦截器立即生效
                setAccessToken(storedAccessToken);
            }
        } catch (error) {
            console.error('Failed to init from storage:', error);
            clearStorage();
        }
    };

    /**
     * 保存到本地存储
     */
    const saveToStorage = () => {
        if (accessToken.value && user.value) {
            const keys = getTokenKeys();
            localStorage.setItem(keys.accessTokenKey, accessToken.value);
            localStorage.setItem(keys.userInfoKey, JSON.stringify(user.value));
        }
    };

    /**
     * 清除本地存储
     */
    const clearStorage = () => {
        const keys = getTokenKeys();
        localStorage.removeItem(keys.accessTokenKey);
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
                saveToStorage();
                // 同步到全局配置，使请求拦截器立即生效
                setAccessToken(response.data.accessToken);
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
                saveToStorage();
                // 同步到全局配置，使请求拦截器立即生效
                setAccessToken(response.data.accessToken);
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
            isLoading.value = false;
        }
    };

    /**
     * 刷新访问令牌（当前未启用，需重新登录）
     */
    const refresh = async () => {
        await logout();
        throw new Error('Token 已过期，请重新登录');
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
