import React, { createContext, useContext, useState, useMemo, useCallback, useRef, ReactNode } from 'react';
import { usersApi } from '@/services';
import { secureStorage } from '@/services/storage';
import type { User, LoginRequest, RegisterRequest, TenantLoginRequest } from '@/services';

// 存储键
const TOKEN_KEY = 'power_claw_access_token';
const REFRESH_TOKEN_KEY = 'power_claw_refresh_token';
const USER_KEY = 'power_claw_user_info';
const REMEMBER_ME_KEY = 'power_claw_remember_me';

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
  initFromStorage: () => Promise<void>;
  getLastUsername: () => string | null;
  getRememberMe: () => boolean;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

// ==================== Storage Helper Functions ====================

const saveToStorage = (
  accessToken: string,
  refreshToken: string,
  user: User,
  remember: boolean = false
) => {
  // Token 直接存储到 localStorage（不经过 JSON 序列化）
  // 因为 axios 拦截器会直接读取，不能有额外的引号
  localStorage.setItem(TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  secureStorage.set(USER_KEY, user);
  secureStorage.set(REMEMBER_ME_KEY, remember);
};

const clearStorage = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  // 保留 USER_KEY 和 REMEMBER_ME_KEY，用于下次登录时填充用户名
};

const loadFromStorage = (): {
  accessToken: string | null;
  refreshToken: string | null;
  user: User | null;
} => {
  try {
    const accessToken = localStorage.getItem(TOKEN_KEY);
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
    const user = secureStorage.get<User>(USER_KEY);

    if (accessToken && refreshToken && user) {
      return { accessToken, refreshToken, user };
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

const getLastUsername = (): string | null => {
  const user = secureStorage.get<User>(USER_KEY);
  return user?.username || null;
};

const getRememberMe = (): boolean => {
  return secureStorage.get<boolean>(REMEMBER_ME_KEY) ?? true; // 默认记住
};

// ==================== Provider ====================

export function UserProvider({ children }: { children: ReactNode }) {
  // State
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true); // 初始为 true，等待自动登录检查

  // 用于防止重复初始化的 ref
  const isInitializedRef = useRef(false);

  // Computed
  const isLoggedIn = useMemo(() => !!accessToken && !!user, [accessToken, user]);
  const isAdmin = useMemo(() => user?.role === 'admin', [user]);
  const isTenant = useMemo(() => user?.role === 'tenant', [user]);

  // 清除存储和状态的辅助函数
  const clearStorageAndState = useCallback(() => {
    setUser(null);
    setAccessToken(null);
    setRefreshToken(null);
    clearStorage();
  }, []);

  // 从本地存储初始化并尝试自动登录
  const initFromStorage = useCallback(async () => {
    // 防止重复初始化
    if (isInitializedRef.current) {
      console.log('[UserContext] Already initialized, skipping...');
      return;
    }
    isInitializedRef.current = true;

    try {
      const { accessToken: token, refreshToken: refresh, user: userData } = loadFromStorage();

      if (token && refresh && userData) {
        // 有 token，尝试验证并自动登录
        console.log('[UserContext] Found stored credentials, attempting auto-login...');
        setAccessToken(token);
        setRefreshToken(refresh);
        setUser(userData);

        // 验证 token 是否有效（通过获取当前用户信息）
        try {
          const response = await usersApi.getCurrentUser();
          if (response.success && response.data) {
            // Token 有效，更新用户信息
            console.log('[UserContext] Auto-login successful');
            setUser(response.data);
            // 更新存储中的用户信息
            const remember = getRememberMe();
            saveToStorage(token, refresh, response.data, remember);
          } else {
            // Token 无效，清除状态
            console.log('[UserContext] Token validation failed, clearing auth state');
            clearStorageAndState();
          }
        } catch (error) {
          // Token 无效或过期，清除状态
          console.log('[UserContext] Auto-login failed, token may be expired:', error);
          clearStorageAndState();
        }
      } else {
        console.log('[UserContext] No stored credentials found');
      }
    } catch (error) {
      console.error('[UserContext] Error during initialization:', error);
      clearStorageAndState();
    } finally {
      setIsLoading(false);
    }
  }, [clearStorageAndState]); // 空依赖数组，函数只创建一次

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
  const login = async (data: LoginRequest, remember: boolean = true) => {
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
  const tenantLogin = async (data: TenantLoginRequest, remember: boolean = true) => {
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
      // 调用后端登出接口（用于服务端日志记录）
      await usersApi.logout();
    } catch (error) {
      // 静默处理 logout 错误，因为前端无论如何都会清理本地状态
      // 常见情况：token 已过期，无法调用后端接口
      console.debug('Logout API call failed (will clear local state anyway):', error);
    } finally {
      // 无论后端是否成功，都清除前端状态
      clearStorageAndState();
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
        const remember = getRememberMe();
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
        const remember = getRememberMe();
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
    initFromStorage,
    getLastUsername,
    getRememberMe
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
