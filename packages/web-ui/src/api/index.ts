import axios, { type AxiosInstance, type AxiosRequestConfig, type AxiosResponse } from 'axios';

// 创建 axios 实例
const api: AxiosInstance = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api',
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json'
    }
});

// 请求拦截器
api.interceptors.request.use(
    (config) => {
        // 可以在这里添加 token 等认证信息
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// 响应拦截器
api.interceptors.response.use(
    (response: AxiosResponse) => {
        return response.data;
    },
    (error) => {
        // 统一错误处理
        const message = error.response?.data?.error || error.message || '请求失败';
        console.error('API Error:', message);
        return Promise.reject(error);
    }
);

export default api;

// 响应类型定义
export interface ApiResponse<T = any> {
    success: boolean;
    data?: T;
    message?: string;
    error?: string;
}

// 导出所有 API 模块
export { agentsApi } from './agents';
export { toolsApi } from './tools';
export { skillsApi } from './skills';
export { modelsApi } from './models';
export { configApi } from './config';
export { sessionApi } from './session';
export { knowledgeApi } from './knowledge';
