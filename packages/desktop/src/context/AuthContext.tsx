import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authService } from '@/services/auth';
import type { User, LoginRequest, RegisterRequest, TenantLoginRequest } from '@xyxandwxx/api-gateway/types';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string, rememberMe?: boolean) => Promise<void>;
  register: (username: string, password: string, role?: 'admin' | 'user' | 'tenant') => Promise<void>;
  tenantLogin: (tenantName: string, tenantSecret: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // 初始化时检查本地存储的认证信息
    const initAuth = async () => {
      const savedUser = authService.getUser();
      const token = authService.getToken();
      const rememberMe = authService.getRememberMe();

      console.log('[Auto Login] Checking saved credentials:', {
        hasUser: !!savedUser,
        hasToken: !!token,
        rememberMe,
        username: savedUser?.username
      });

      // 如果用户选择了记住登录，且有保存的用户信息和 token
      if (rememberMe && savedUser && token) {
        console.log('[Auto Login] Restoring user session:', savedUser.username);
        // 直接恢复登录状态（不验证 API，避免网络问题导致自动登录失败）
        setUser(savedUser);
        setIsLoading(false);

        // 在后台尝试刷新用户信息（如果失败也不影响自动登录）
        // 注意：这个在 setIsLoading(false) 之后执行，不阻塞界面显示
        authService.fetchCurrentUser()
          .then(freshUser => {
            console.log('[Auto Login] User info refreshed successfully');
            setUser(freshUser);
          })
          .catch(error => {
            console.warn('[Auto Login] Failed to refresh user info, using cached data:', error);
            // 不清除认证信息，继续使用缓存的用户数据
          });
      } else {
        console.log('[Auto Login] No saved session or remember me is off');
        setIsLoading(false);
      }
    };

    initAuth();
  }, []);

  const login = async (username: string, password: string, rememberMe: boolean = true) => {
    const data: LoginRequest = { username, password };
    const result = await authService.login(data, rememberMe);
    setUser(result.user);
  };

  const register = async (username: string, password: string, role?: 'admin' | 'user' | 'tenant') => {
    const data: RegisterRequest = { username, password, role };
    const result = await authService.register(data);
    setUser(result.user);
  };

  const tenantLogin = async (tenantName: string, tenantSecret: string) => {
    const data: TenantLoginRequest = { tenantName, tenantSecret };
    const result = await authService.tenantLogin(data);
    setUser(result.user);
  };

  const logout = async () => {
    await authService.logout();
    setUser(null);
  };

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    register,
    tenantLogin,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
