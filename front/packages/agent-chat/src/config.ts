/**
 * Agent Chat 模块配置接口
 * 允许外部组件传入 API、WebSocket、Token 存储等配置
 */

import { setApiInstance } from '@xyxandwxx/api-gateway';
import axios, { type AxiosInstance } from 'axios';
import { ElMessage } from 'element-plus';

/** Token 存储配置 */
export interface TokenStorageConfig {
  /** 当前登录用户的 Access Token */
  accessToken: string;
  /** 当前登录用户的 Refresh Token */
  refreshToken: string;
  /** Access Token 的 localStorage key */
  accessTokenKey: string;
  /** Refresh Token 的 localStorage key */
  refreshTokenKey: string;
  /** 用户信息的 localStorage key */
  userInfoKey: string;
}

/** API 配置 */
export interface ApiConfig {
  /** REST API 基础 URL */
  baseUrl?: string;
  /** 已有的 axios 实例（如果提供，将直接使用而不创建新实例） */
  instance?: AxiosInstance;
}

/** WebSocket 配置 */
export interface WebSocketConfig {
  /** WebSocket 主机地址 */
  host: string;
  /** WebSocket 端口 */
  port: number;
  /** WebSocket 路径 */
  path: string;
  /** 重连延迟（毫秒） */
  reconnectDelay?: number;
}

/** 模块配置 */
export interface AgentChatConfig {
  /** Token 存储配置 */
  tokenStorage: TokenStorageConfig;
  /** API 配置 */
  api: ApiConfig;
  /** WebSocket 配置 */
  websocket: WebSocketConfig;
}

/** 默认 Token 存储配置 */
const DEFAULT_TOKEN_STORAGE: TokenStorageConfig = {
  accessToken: '',
  refreshToken: '',
  accessTokenKey: 'power_claw_access_token',
  refreshTokenKey: 'power_claw_refresh_token',
  userInfoKey: 'power_claw_user_info'
};

/** 默认 API 配置 */
const DEFAULT_API_CONFIG: ApiConfig = {
  baseUrl: 'http://localhost:3000/api'
};

/** 默认 WebSocket 配置 */
const DEFAULT_WEBSOCKET_CONFIG: WebSocketConfig = {
  host: 'localhost',
  port: 3000,
  path: '/ws',
  reconnectDelay: 3000
};

/** 全局配置实例 */
let globalConfig: AgentChatConfig = {
  tokenStorage: DEFAULT_TOKEN_STORAGE,
  api: DEFAULT_API_CONFIG,
  websocket: DEFAULT_WEBSOCKET_CONFIG
};

/** 全局 axios 实例 */
let apiInstance: AxiosInstance | null = null;

/** Token 异常回调（401/403 时触发） */
let onTokenExpiredCallback: (() => void) | null = null;

/**
 * 设置 Token 异常回调
 * 当 HTTP 请求返回 401 或 403 时触发
 * @param callback 回调函数
 */
export function setOnTokenExpired(callback: () => void): void {
  onTokenExpiredCallback = callback;
}

/**
 * 设置当前 Access Token
 * 登录成功后调用，使请求拦截器立即生效
 * @param token 访问令牌
 */
export function setAccessToken(token: string): void {
  globalConfig.tokenStorage.accessToken = token;
}

/**
 * 清除当前 Access Token
 * 登出时调用
 */
export function clearAccessToken(): void {
  globalConfig.tokenStorage.accessToken = '';
}

/**
 * 设置当前 Refresh Token
 * 登录成功后调用，使刷新逻辑立即生效
 * @param token 刷新令牌
 */
export function setRefreshToken(token: string): void {
  globalConfig.tokenStorage.refreshToken = token;
}

/**
 * 清除当前 Refresh Token
 * 登出时调用
 */
export function clearRefreshToken(): void {
  globalConfig.tokenStorage.refreshToken = '';
}

/**
 * 创建并配置 axios 实例
 * 自动添加 token 拦截器和错误处理拦截器
 */
function createApiInstance(): AxiosInstance {
  const instance = axios.create({
    baseURL: globalConfig.api.baseUrl,
    timeout: 30000,
    headers: { 'Content-Type': 'application/json' }
  });

  // 请求拦截器：自动填入 token（优先使用内存中的 accessToken，其次读 localStorage）
  instance.interceptors.request.use((config) => {
    const token = globalConfig.tokenStorage.accessToken || localStorage.getItem(globalConfig.tokenStorage.accessTokenKey);
    if (token && config.headers) {
      // console.log(`[API] 添加 token 到请求头: ${token}`);
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  // 响应拦截器：对非 200 返回进行处理
  instance.interceptors.response.use(
    (response) => response.data,
    (error) => {
      const status = error.response?.status;
      const message = error.response?.data?.error || error.message || '请求失败';

      // Token 异常（401 未授权 / 403 禁止访问）触发回调
      if (status === 401 || status === 403) {
        console.error(`[API] Token 异常 (${status}):`, message);
        if (onTokenExpiredCallback) {
          onTokenExpiredCallback();
        }
      } else {
        console.error(`[API] 请求失败 (${status}):`, message);
      }

      return Promise.reject(new Error(message));
    }
  );

  return instance;
}

/**
 * 获取 axios 实例
 * 如果未初始化则自动创建
 */
export function getApiInstance(): AxiosInstance {
  if (!apiInstance) {
    apiInstance = createApiInstance();
  }
  return apiInstance;
}

/**
 * 初始化模块配置
 * 应在使用模块前调用，通常在应用入口处
 * @param config 模块配置（部分或完整）
 * @returns 返回使用的 axios 实例
 */
export function initAgentChatConfig(config: Partial<AgentChatConfig>): AxiosInstance {
  globalConfig = {
    ...globalConfig,
    ...config,
    tokenStorage: {
      ...globalConfig.tokenStorage,
      ...config.tokenStorage
    },
    api: {
      ...globalConfig.api,
      ...config.api
    },
    websocket: {
      ...globalConfig.websocket,
      ...config.websocket
    }
  };

  // 如果传入了已有的 axios 实例，直接使用；否则创建新实例
  if (config.api?.instance) {
    apiInstance = config.api.instance;
  } else if (globalConfig.api && globalConfig.api.baseUrl) {
    apiInstance = createApiInstance();
  }

  // 将实例注入到 api-gateway
  if (apiInstance) {
    setApiInstance(apiInstance);
  }

  return apiInstance!;
}

/**
 * 获取当前模块配置
 * @returns 当前配置的副本
 */
export function getAgentChatConfig(): AgentChatConfig {
  return {
    tokenStorage: { ...globalConfig.tokenStorage },
    api: { ...globalConfig.api },
    websocket: { ...globalConfig.websocket }
  };
}

/**
 * 获取 Token 存储配置
 * @returns Token 存储配置
 */
export function getTokenStorageConfig(): TokenStorageConfig {
  return { ...globalConfig.tokenStorage };
}

/**
 * 获取 API 配置
 * @returns API 配置
 */
export function getApiConfig(): ApiConfig {
  return { ...globalConfig.api };
}

/**
 * 获取 WebSocket 配置
 * @returns WebSocket 配置
 */
export function getWebSocketConfig(): WebSocketConfig {
  return { ...globalConfig.websocket };
}
