import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authService } from '@/services/auth';
import type { User, LoginRequest, RegisterRequest, TenantLoginRequest } from '@xyxandwxx/api-gateway/types';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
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

      if (savedUser && token) {
        try {
          // 验证 token 是否仍然有效
          await authService.fetchCurrentUser();
          setUser(savedUser);
        } catch (error) {
          // Token 无效，清除认证信息
          authService.clearAuth();
          setUser(null);
        }
      }
      setIsLoading(false);
    };

    initAuth();
  }, []);

  const login = async (username: string, password: string) => {
    const data: LoginRequest = { username, password };
    const result = await authService.login(data);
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
