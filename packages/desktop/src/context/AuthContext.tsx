import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authService } from '@/services/auth';
import { apiService } from '@/services/api';
import type { User, LoginResponse } from '@/types';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  tenantLogin: (tenantName: string, tenantSecret: string) => Promise<void>;
  logout: () => void;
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
          await apiService.getCurrentUser();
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
    try {
      const response: LoginResponse = await apiService.login(username, password);
      if (response.success) {
        authService.saveAuth(response.data);
        setUser(response.data.user);
      } else {
        throw new Error(response.message || 'Login failed');
      }
    } catch (error) {
      throw error;
    }
  };

  const tenantLogin = async (tenantName: string, tenantSecret: string) => {
    try {
      const response: LoginResponse = await apiService.tenantLogin(tenantName, tenantSecret);
      if (response.success) {
        authService.saveAuth(response.data);
        setUser(response.data.user);
      } else {
        throw new Error(response.message || 'Tenant login failed');
      }
    } catch (error) {
      throw error;
    }
  };

  const logout = () => {
    authService.clearAuth();
    setUser(null);
  };

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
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
