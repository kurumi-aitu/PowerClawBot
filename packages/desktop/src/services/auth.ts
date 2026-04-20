import { usersApi } from './index';
import type { User, LoginRequest, RegisterRequest, TenantLoginRequest } from './index';
import { secureStorage } from './storage';

// 与 index.ts 保持一致的存储键
const TOKEN_KEY = 'power_claw_access_token';
const REFRESH_TOKEN_KEY = 'power_claw_refresh_token';
const USER_KEY = 'power_claw_user_info';
const REMEMBER_ME_KEY = 'power_claw_remember_me';
const LAST_USERNAME_KEY = 'power_claw_last_username';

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
  saveAuth(data: AuthData, rememberMe: boolean = true): void {
    console.log('[Auth] Saving auth data:', {
      username: data.user.username,
      rememberMe,
      hasToken: !!data.accessToken
    });
    secureStorage.set(TOKEN_KEY, data.accessToken);
    secureStorage.set(REFRESH_TOKEN_KEY, data.refreshToken);
    secureStorage.set(USER_KEY, data.user);
    secureStorage.set(REMEMBER_ME_KEY, rememberMe);
    // 保存最后登录的用户名（总是保存，用于下次登录时填充）
    secureStorage.set(LAST_USERNAME_KEY, data.user.username);
  }

  // 获取 token
  getToken(): string | null {
    return secureStorage.getString(TOKEN_KEY);
  }

  // 获取刷新 token
  getRefreshToken(): string | null {
    return secureStorage.getString(REFRESH_TOKEN_KEY);
  }

  // 获取当前用户
  getUser(): User | null {
    return secureStorage.get<User>(USER_KEY);
  }

  // 获取是否记住登录
  getRememberMe(): boolean {
    return secureStorage.get<boolean>(REMEMBER_ME_KEY) ?? true; // 默认记住
  }

  // 清除认证信息
  clearAuth(): void {
    secureStorage.remove(TOKEN_KEY);
    secureStorage.remove(REFRESH_TOKEN_KEY);
    secureStorage.remove(USER_KEY);
    // 保留 REMEMBER_ME_KEY 和 LAST_USERNAME_KEY，用于下次登录时使用
  }

  // 获取上次登录的用户名
  getLastUsername(): string | null {
    return secureStorage.getString(LAST_USERNAME_KEY);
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
  async login(data: LoginRequest, rememberMe: boolean = true): Promise<AuthData> {
    const response = await usersApi.login(data);
    if (response.success && response.data) {
      const authData: AuthData = {
        user: response.data.user,
        accessToken: response.data.accessToken,
        refreshToken: response.data.refreshToken,
      };
      this.saveAuth(authData, rememberMe);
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
