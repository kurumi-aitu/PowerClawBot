/**
 * Agent Chat 模块配置接口
 * 允许外部组件传入 API、WebSocket、Token 存储等配置
 */

import { setApiInstance } from '@xyxandwxx/api-gateway';
import axios, { type AxiosInstance } from 'axios';
import { ElMessage } from 'element-plus';

/** Token 存储配置 */
export interface TokenStorageConfig {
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
  baseUrl: string;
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

  // 请求拦截器：自动填入 token
  instance.interceptors.request.use((config) => {
    const token = globalConfig.tokenStorage.accessTokenKey || localStorage.getItem(globalConfig.tokenStorage.userInfoKey);
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  // 响应拦截器：对非 200 返回进行全局弹窗提示
  instance.interceptors.response.use(
    (response) => response.data,
    (error) => {
      const status = error.response?.status;
      const message = error.response?.data?.error || error.message || '请求失败';

      // 对非 200 状态码进行弹窗提示
      if (status && status !== 200) {
        // switch (status) {
        //   case 401:
        //     ElMessage.error('登录已过期，请重新登录');
        //     break;
        //   case 403:
        //     ElMessage.error('没有权限访问该资源');
        //     break;
        //   case 404:
        //     ElMessage.error('请求的资源不存在');
        //     break;
        //   case 500:
        //     ElMessage.error('服务器内部错误');
        //     break;
        //   default:
        //     ElMessage.error(`请求失败 (${status}): ${message}`);
        // }
        console.error(error);
      } else {
        // ElMessage.error(message);
        console.error(error);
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
 */
export function initAgentChatConfig(config: Partial<AgentChatConfig>): void {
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

  // 重新创建 axios 实例以应用新配置
  if(globalConfig.api && globalConfig.api.baseUrl) {
    apiInstance = createApiInstance();
    setApiInstance(apiInstance);
  }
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
