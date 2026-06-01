import axios, { type AxiosInstance, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { setApiInstance } from '@xyxandwxx/api-gateway';

// Token 存储键（与 main.tsx 中写入时保持一致）
const ACCESS_TOKEN_KEY = 'power_claw_access_token';
const REFRESH_TOKEN_KEY = 'power_claw_refresh_token';

// 创建 axios 实例
const api: AxiosInstance = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api',
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json'
    }
});

// 请求拦截器：自动附加 token
api.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
        const token = localStorage.getItem(ACCESS_TOKEN_KEY);
        if (token && config.headers) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// 响应拦截器：处理 401 自动刷新 token
api.interceptors.response.use(
    (response: AxiosResponse) => {
        if (response.config.responseType === 'blob') {
            return response;
        }
        return response.data;
    },
    async (error) => {
        const originalRequest = error.config;

        if (
            error.response?.status === 401 &&
            !originalRequest._retry &&
            !originalRequest.url?.includes('/login') &&
            !originalRequest.url?.includes('/refresh')
        ) {
            originalRequest._retry = true;

            try {
                const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
                if (refreshToken) {
                    const response = await axios.post(
                        `${api.defaults.baseURL}/users/refresh`,
                        { refreshToken }
                    );

                    if (response.data.success && response.data.data) {
                        const { accessToken, refreshToken: newRefreshToken } = response.data.data;
                        localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
                        localStorage.setItem(REFRESH_TOKEN_KEY, newRefreshToken);

                        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
                        return api(originalRequest);
                    }
                }
            } catch {
                // 刷新失败，清除 token
                localStorage.removeItem(ACCESS_TOKEN_KEY);
                localStorage.removeItem(REFRESH_TOKEN_KEY);
            }
        }

        const message = error.response?.data?.error || error.message || '请求失败';
        console.error('API Error:', message);
        return Promise.reject(error);
    }
);

// 将 axios 实例注入 api-gateway，确保所有 API 调用都经过此实例
setApiInstance(api);

export default api;

// 从 api-gateway 重新导出所有需要的 API 模块和类型
export {
    type ApiResponse,
    usersApi,
    messagesApi,
    agentsApi,
    sessionApi,
} from '@xyxandwxx/api-gateway';

export type {
    Agent,
    HistoryMessage,
    SessionOverview,
    User,
    MessagesResponse,
} from '@xyxandwxx/api-gateway';
