import type { ITools } from '@xyxandwxx/common';
import api, { type ApiResponse } from './index.js';



export const toolsApi = {
    // 获取所有工具
    getAll: () => api.get<any, ApiResponse<ITools[]>>('/tools'),

    // 获取单个工具
    getOne: (name: string) => api.get<any, ApiResponse<ITools>>(`/tools/${name}`),

    // 测试工具
    test: (toolName: string, params: any) =>
        api.post<any, ApiResponse>(`/tools/${toolName}/test`, params),

    // 禁用/启用工具
    disable: (name: string, disabled: boolean) =>
        api.post<any, ApiResponse>(`/tools/${name}/disable`, { disabled })
};
