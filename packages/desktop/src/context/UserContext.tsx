import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { usersApi } from '../../../api-gateway/src/api';
import type { User, LoginRequest, RegisterRequest, TenantLoginRequest } from '../../../api-gateway/src/types';

// ==================== Token存储键 ====================

const ACCESS_TOKEN_KEY = 'power_claw_access_token';
const REFRESH_TOKEN_KEY = 'power_claw_refresh_token';
const USER_INFO_KEY = 'power_claw_user_info';
const REMEMBER_LOGIN_KEY = 'power_claw_remember_login';

// ==================== Context 类型定义 ====================

interface UserContextType {
  // State
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;

  // Computed
  isLoggedIn: boolean;
  isAdmin: boolean;
  isTenant: boolean;

  // Actions
  register: (data: RegisterRequest) => Promise<any>;
  login: (data: LoginRequest, remember?: boolean) => Promise<any>;
  tenantLogin: (data: TenantLoginRequest, remember?: boolean) => Promise<any>;
  logout: () => Promise<void>;
  refresh: () => Promise<any>;
  fetchCurrentUser: () => Promise<User | undefined>;
  initFromStorage: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

// ==================== Storage Helper Functions ====================

const saveToStorage = (
  accessToken: string,
  refreshToken: string,
  user: User,
  remember: boolean = false
) => {
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem(ACCESS_TOKEN_KEY, accessToken);
  storage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  storage.setItem(USER_INFO_KEY, JSON.stringify(user));
  localStorage.setItem(REMEMBER_LOGIN_KEY, remember.toString());
};

const clearStorage = () => {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(USER_INFO_KEY);
  localStorage.removeItem(REMEMBER_LOGIN_KEY);
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  sessionStorage.removeItem(USER_INFO_KEY);
};

const loadFromStorage = (): {
  accessToken: string | null;
  refreshToken: string | null;
  user: User | null;
} => {
  try {
    const remember = localStorage.getItem(REMEMBER_LOGIN_KEY) === 'true';
    const storage = remember ? localStorage : sessionStorage;

    const storedAccessToken = storage.getItem(ACCESS_TOKEN_KEY);
    const storedRefreshToken = storage.getItem(REFRESH_TOKEN_KEY);
    const storedUser = storage.getItem(USER_INFO_KEY);

    if (storedAccessToken && storedRefreshToken && storedUser) {
      return {
        accessToken: storedAccessToken,
        refreshToken: storedRefreshToken,
        user: JSON.parse(storedUser)
      };
    }
  } catch (error) {
    console.error('Failed to load from storage:', error);
    clearStorage();
  }

  return {
    accessToken: null,
    refreshToken: null,
    user: null
  };
};

// ==================== Provider ====================

export function UserProvider({ children }: { children: ReactNode }) {
  // State
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Computed
  const isLoggedIn = useMemo(() => !!accessToken && !!user, [accessToken, user]);
  const isAdmin = useMemo(() => user?.role === 'admin', [user]);
  const isTenant = useMemo(() => user?.role === 'tenant', [user]);

  // 从本地存储初始化
  const initFromStorage = () => {
    const { accessToken: token, refreshToken: refresh, user: userData } = loadFromStorage();
    if (token && refresh && userData) {
      setAccessToken(token);
      setRefreshToken(refresh);
      setUser(userData);
    }
  };

  // 用户注册
  const register = async (data: RegisterRequest) => {
    try {
      setIsLoading(true);
      const response = await usersApi.register(data);
      if (response.success) {
        return response.data;
      }
      throw new Error(response.error || 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  // 用户登录
  const login = async (data: LoginRequest, remember: boolean = false) => {
    try {
      setIsLoading(true);
      const response = await usersApi.login(data);

      if (response.success && response.data) {
        setUser(response.data.user);
        setAccessToken(response.data.accessToken);
        setRefreshToken(response.data.refreshToken);
        saveToStorage(
          response.data.accessToken,
          response.data.refreshToken,
          response.data.user,
          remember
        );
        return response.data;
      }
      throw new Error(response.error || 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  // 租户登录
  const tenantLogin = async (data: TenantLoginRequest, remember: boolean = false) => {
    try {
      setIsLoading(true);
      const response = await usersApi.tenantLogin(data);

      if (response.success && response.data) {
        setUser(response.data.user);
        setAccessToken(response.data.accessToken);
        setRefreshToken(response.data.refreshToken);
        saveToStorage(
          response.data.accessToken,
          response.data.refreshToken,
          response.data.user,
          remember
        );
        return response.data;
      }
      throw new Error(response.error || 'Tenant login failed');
    } finally {
      setIsLoading(false);
    }
  };

  // 用户登出
  const logout = async () => {
    try {
      setIsLoading(true);
      // 调用后端登出接口
      await usersApi.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      // 无论后端是否成功，都清除前端状态
      setUser(null);
      setAccessToken(null);
      setRefreshToken(null);
      clearStorage();
      setIsLoading(false);
    }
  };

  // 刷新访问令牌
  const refresh = async () => {
    if (!refreshToken) {
      throw new Error('No refresh token available');
    }

    try {
      const response = await usersApi.refreshToken({
        refreshToken: refreshToken
      });

      if (response.success && response.data) {
        setAccessToken(response.data.accessToken);
        setRefreshToken(response.data.refreshToken);

        // 保持原有的记住登录状态
        const remember = localStorage.getItem(REMEMBER_LOGIN_KEY) === 'true';
        if (user) {
          saveToStorage(
            response.data.accessToken,
            response.data.refreshToken,
            user,
            remember
          );
        }
        return response.data;
      }
      throw new Error(response.error || 'Token refresh failed');
    } catch (error) {
      // 刷新失败，清除登录状态
      await logout();
      throw error;
    }
  };

  // 获取当前用户信息
  const fetchCurrentUser = async () => {
    try {
      setIsLoading(true);
      const response = await usersApi.getCurrentUser();

      if (response.success && response.data) {
        setUser(response.data);

        // 保持原有的记住登录状态
        const remember = localStorage.getItem(REMEMBER_LOGIN_KEY) === 'true';
        if (accessToken && refreshToken) {
          saveToStorage(accessToken, refreshToken, response.data, remember);
        }
        return response.data;
      }
      throw new Error(response.error || 'Failed to fetch user info');
    } finally {
      setIsLoading(false);
    }
  };

  // 初始化时从本地存储恢复状态
  useEffect(() => {
    initFromStorage();
  }, []);

  const value: UserContextType = {
    // State
    user,
    accessToken,
    refreshToken,
    isLoading,

    // Computed
    isLoggedIn,
    isAdmin,
    isTenant,

    // Actions
    register,
    login,
    tenantLogin,
    logout,
    refresh,
    fetchCurrentUser,
    initFromStorage
  };

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser(): UserContextType {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}
