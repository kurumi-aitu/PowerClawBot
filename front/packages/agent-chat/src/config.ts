/**
 * Agent Chat 模块配置接口
 * 允许外部组件传入 API、WebSocket、Token 存储等配置
 */

import { setApiInstance } from "@xyxandwxx/api-gateway";
import axios from 'axios';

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

  const instance = axios.create({
    baseURL: globalConfig.api.baseUrl,
    timeout: 10000
  });
  instance.interceptors.response.use(
    
  );

  instance.interceptors.request.use(
    
  );

  setApiInstance(instance);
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
