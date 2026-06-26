/**
 * Agent Chat 模块配置接口
 * 允许外部组件传入 API、WebSocket、Token 存储等配置
 */

import { setApiInstance, getApiInstance, SSEClient, setSSEClient } from '@xyxandwxx/api-gateway';
import axios, { type AxiosInstance } from 'axios';

/** 重新导出 getApiInstance，统一使用 api-gateway 的实例管理 */
export { getApiInstance } from '@xyxandwxx/api-gateway';

/** 默认 token 的 localStorage key */
export const TOKEN_KEY_DEFAULT = 'power_claw_token';


/** Token 存储配置 */
export interface TokenStorageConfig {
  /** 当前登录用户的 Token */
  token: string;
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
  token: '',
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

/**
 * Token 异常回调（401/403 时触发）
 * 由 userStore.init() 内部注册，外部不应直接操作
 */
let onTokenExpiredCallback: (() => void) | null = null;

/**
 * 注册 Token 异常处理器（内部方法，由 userStore 调用）
 * @param callback 回调函数
 */
export function registerTokenExpiredHandler(callback: () => void): void {
  onTokenExpiredCallback = callback;
}

/**
 * 设置当前 Token
 * 登录成功后调用，使请求拦截器立即生效
 * @param token 访问令牌
 */
export function setToken(token: string): void {
  if(token !== globalConfig.tokenStorage.token) {
    globalConfig.tokenStorage.token = token;
  }
  localStorage.setItem(TOKEN_KEY_DEFAULT, token);
}

/**
 * 获取当前 Token
 * @returns 当前 Token（如果存在）
 */
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY_DEFAULT);
}


/**
 * 清除当前 Token
 * 登出时调用
 */
export function clearToken(): void {
  console.log('[Config] 清除 Token');
  console.trace();
  globalConfig.tokenStorage.token = '';
  localStorage.removeItem(TOKEN_KEY_DEFAULT);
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

  // 请求拦截器：自动填入 token（优先使用内存中的 token，其次读 localStorage）
  instance.interceptors.request.use((config) => {
    const token = globalConfig.tokenStorage.token || localStorage.getItem(TOKEN_KEY_DEFAULT);
    if (token && config.headers) {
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
        onTokenExpiredCallback?.();
      } else {
        console.error(`[API] 请求失败 (${status}):`, message);
      }

      return Promise.reject(error);
    }
  );

  return instance;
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
    // @ts-ignore
    websocket: {
      ...config.websocket
    }
  };

  console.log('[agent-chat] initAgentChatConfig 完成, websocket:', globalConfig.websocket);

  // 仅在 token 非空时写入 localStorage，避免覆盖已有的登录 token
  if (globalConfig.tokenStorage.token && globalConfig.tokenStorage.token !== '') {
    setToken(globalConfig.tokenStorage.token);
  }

  // 如果传入了已有的 axios 实例，直接使用；否则创建新实例
  let instance: AxiosInstance;
  if (config.api?.instance) {
    instance = config.api.instance;
  } else {
    instance = createApiInstance();
  }

  // 将实例注入到 api-gateway，统一全局实例管理
  setApiInstance(instance);

  // 创建并配置 SSE 客户端，与 axios 共享相同的认证逻辑
  const sseClient = new SSEClient({
    baseURL: globalConfig.api.baseUrl,
    timeout: 30000,
  });

  // 请求拦截器：自动注入 token（与 axios 拦截器逻辑一致）
  sseClient.addRequestInterceptor((config) => {
    const token = globalConfig.tokenStorage.token || localStorage.getItem(TOKEN_KEY_DEFAULT);
    if (token) {
      config.headers = {
        ...config.headers,
        'Authorization': `Bearer ${token}`,
      };
    }
    return config;
  });

  // 响应拦截器：处理 token 异常
  sseClient.addResponseInterceptor({
    onError: (error) => {
      if (error.message.includes('401') || error.message.includes('403')) {
        console.error(`[SSE] Token 异常:`, error.message);
        onTokenExpiredCallback?.();
      }
      return error;
    },
  });

  setSSEClient(sseClient);

  return instance;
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
