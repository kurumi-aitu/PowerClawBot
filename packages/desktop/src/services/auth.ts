import { usersApi } from '@xyxandwxx/api-gateway/api';
import type { User, LoginRequest, RegisterRequest, TenantLoginRequest } from '@xyxandwxx/api-gateway/types';

const TOKEN_KEY = 'power-claw-token';
const REFRESH_TOKEN_KEY = 'power-claw-refresh-token';
const USER_KEY = 'power-claw-user';

export interface AuthData {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export class AuthService {
  private static instance: AuthService;

  private constructor() {}

  static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  // 保存认证信息
  saveAuth(data: AuthData): void {
    localStorage.setItem(TOKEN_KEY, data.accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  }

  // 获取 token
  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  // 获取刷新 token
  getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  }

  // 获取当前用户
  getUser(): User | null {
    const userStr = localStorage.getItem(USER_KEY);
    if (!userStr) return null;
    try {
      return JSON.parse(userStr) as User;
    } catch {
      return null;
    }
  }

  // 清除认证信息
  clearAuth(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  // 检查是否已认证
  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  // 用户注册
  async register(data: RegisterRequest): Promise<AuthData> {
    const response = await usersApi.register(data);
    if (response.success && response.data) {
      // 注册成功后自动登录
      const loginResponse = await usersApi.login({
        username: data.username,
        password: data.password,
      });
      if (loginResponse.success && loginResponse.data) {
        const authData: AuthData = {
          user: loginResponse.data.user,
          accessToken: loginResponse.data.accessToken,
          refreshToken: loginResponse.data.refreshToken,
        };
        this.saveAuth(authData);
        return authData;
      }
      throw new Error(loginResponse.error || 'Auto login after register failed');
    }
    throw new Error(response.error || 'Registration failed');
  }

  // 用户登录
  async login(data: LoginRequest): Promise<AuthData> {
    const response = await usersApi.login(data);
    if (response.success && response.data) {
      const authData: AuthData = {
        user: response.data.user,
        accessToken: response.data.accessToken,
        refreshToken: response.data.refreshToken,
      };
      this.saveAuth(authData);
      return authData;
    }
    throw new Error(response.error || 'Login failed');
  }

  // 租户登录
  async tenantLogin(data: TenantLoginRequest): Promise<AuthData> {
    const response = await usersApi.tenantLogin(data);
    if (response.success && response.data) {
      const authData: AuthData = {
        user: response.data.user,
        accessToken: response.data.accessToken,
        refreshToken: response.data.refreshToken,
      };
      this.saveAuth(authData);
      return authData;
    }
    throw new Error(response.error || 'Tenant login failed');
  }

  // 用户登出
  async logout(): Promise<void> {
    try {
      await usersApi.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      this.clearAuth();
    }
  }

  // 获取当前用户信息
  async fetchCurrentUser(): Promise<User> {
    const response = await usersApi.getCurrentUser();
    if (response.success && response.data) {
      const user = response.data;
      // 更新本地存储的用户信息
      const authData = this.getAuthData();
      if (authData) {
        authData.user = user;
        this.saveAuth(authData);
      }
      return user;
    }
    throw new Error(response.error || 'Failed to fetch user info');
  }

  // 获取完整的认证数据
  private getAuthData(): AuthData | null {
    const user = this.getUser();
    const accessToken = this.getToken();
    const refreshToken = this.getRefreshToken();
    if (user && accessToken && refreshToken) {
      return { user, accessToken, refreshToken };
    }
    return null;
  }
}

export const authService = AuthService.getInstance();
