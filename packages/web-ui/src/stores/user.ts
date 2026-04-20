import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { usersApi } from '../../../api-gateway/src/api/index.js';
import type { User, LoginRequest, RegisterRequest, TenantLoginRequest } from '../../../api-gateway/src/types/index.js';

/**
 * Token存储键
 */
const ACCESS_TOKEN_KEY = 'power_claw_access_token';
const REFRESH_TOKEN_KEY = 'power_claw_refresh_token';
const USER_INFO_KEY = 'power_claw_user_info';

export const useUserStore = defineStore('user', () => {
    // 状态
    const user = ref<User | null>(null);
    const accessToken = ref<string | null>(null);
    const refreshToken = ref<string | null>(null);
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
            const storedAccessToken = localStorage.getItem(ACCESS_TOKEN_KEY);
            const storedRefreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
            const storedUser = localStorage.getItem(USER_INFO_KEY);

            if (storedAccessToken && storedRefreshToken && storedUser) {
                accessToken.value = storedAccessToken;
                refreshToken.value = storedRefreshToken;
                user.value = JSON.parse(storedUser);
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
        if (accessToken.value && refreshToken.value && user.value) {
            localStorage.setItem(ACCESS_TOKEN_KEY, accessToken.value);
            localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken.value);
            localStorage.setItem(USER_INFO_KEY, JSON.stringify(user.value));
        }
    };

    /**
     * 清除本地存储
     */
    const clearStorage = () => {
        localStorage.removeItem(ACCESS_TOKEN_KEY);
        localStorage.removeItem(REFRESH_TOKEN_KEY);
        localStorage.removeItem(USER_INFO_KEY);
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
                refreshToken.value = response.data.refreshToken;
                saveToStorage();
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
                refreshToken.value = response.data.refreshToken;
                saveToStorage();
                return response.data;
            }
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
            refreshToken.value = null;
            clearStorage();
            isLoading.value = false;
        }
    };

    /**
     * 刷新访问令牌
     */
    const refresh = async () => {
        if (!refreshToken.value) {
            throw new Error('No refresh token available');
        }

        try {
            const response = await usersApi.refreshToken({
                refreshToken: refreshToken.value
            });

            if (response.success && response.data) {
                accessToken.value = response.data.accessToken;
                refreshToken.value = response.data.refreshToken;
                saveToStorage();
                return response.data;
            }
            throw new Error(response.error || 'Token refresh failed');
        } catch (error) {
            // 刷新失败，清除登录状态
            await logout();
            throw error;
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
        refreshToken,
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
