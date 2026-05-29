import axios, { type AxiosInstance, type AxiosRequestConfig, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { setApiInstance } from '@xyxandwxx/api-gateway';

// Token存储键
const ACCESS_TOKEN_KEY = 'power_claw_access_token';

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
    (config: InternalAxiosRequestConfig) => {
        // 从本地存储获取token并添加到请求头
        const token = localStorage.getItem(ACCESS_TOKEN_KEY);
        if (token && config.headers) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// 响应拦截器
api.interceptors.response.use(
    (response: AxiosResponse) => {
        // 对于blob响应，返回完整的response对象
        if (response.config.responseType === 'blob') {
            return response;
        }
        return response.data;
    },
    async (error) => {
        const originalRequest = error.config;

        // 如果是401错误且不是登录、注册、刷新token接口
        if (
            error.response?.status === 401 &&
            !originalRequest._retry &&
            !originalRequest.url?.includes('/login') &&
            !originalRequest.url?.includes('/register') &&
            !originalRequest.url?.includes('/refresh')
        ) {
            originalRequest._retry = true;

            try {
                // 尝试刷新token
                const refreshToken = localStorage.getItem('power_claw_refresh_token');
                if (refreshToken) {
                    const response = await axios.post(
                        `${api.defaults.baseURL}/users/refresh`,
                        { refreshToken }
                    );

                    if (response.data.success && response.data.data) {
                        const { accessToken, refreshToken: newRefreshToken } = response.data.data;
                        localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
                        localStorage.setItem('power_claw_refresh_token', newRefreshToken);

                        // 重新发送原请求
                        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
                        return api(originalRequest);
                    }
                }
            } catch (refreshError) {
                // 刷新token失败，清除本地存储并跳转到登录页
                localStorage.removeItem(ACCESS_TOKEN_KEY);
                localStorage.removeItem('power_claw_refresh_token');
                localStorage.removeItem('power_claw_user_info');

                // 如果不在登录页，跳转到登录页
                if (window.location.pathname !== '/login') {
                    window.location.href = '/login';
                }
                return Promise.reject(refreshError);
            }
        }

        // 统一错误处理
        const message = error.response?.data?.error || error.message || '请求失败';
        console.error('API Error:', message);
        return Promise.reject(error);
    }
);

// 将 axios 实例注入 api-gateway
setApiInstance(api);

export default api;

// 健康检查 API
export const healthApi = {
    /**
     * 检查后端服务是否正常运行
     */
    check: async (): Promise<{ success: boolean; timestamp?: string }> => {
        try {
            const response = await api.get('/health', {
                timeout: 3000, // 3秒超时
                // 不需要认证
                headers: {
                    Authorization: undefined
                }
            });
            return {
                success: true,
                timestamp: response.timestamp
            };
        } catch (error) {
            return {
                success: false
            };
        }
    }
};

// 从 api-gateway 重新导出所有 API 模块和类型
export {
    type ApiResponse,
    usersApi,
    agentsApi,
    agentGroupsApi,
    configApi,
    modelsApi,
    skillsApi,
    toolsApi,
    sessionApi,
    messagesApi,
    mcpsApi,
    type McpService,
    issuesApi,
    type IssueBoardSummary,
    type IssueBoardDetail,
    tasksApi,
    knowledgeApi,
    type KnowledgeGroup
} from '@xyxandwxx/api-gateway';

// 重新导出数据类型
export type {
    Agent,
    CallUsageData,
    SessionOverview,
    HistoryMessage,
    User,
    LoginRequest,
    LoginResponse,
    RegisterRequest,
    RegisterResponse,
    RefreshTokenRequest,
    RefreshTokenResponse,
    TenantLoginRequest,
    UserListItem,
    UpdateUserAgentRequest,
    MessagesResponse
} from '@xyxandwxx/api-gateway';
