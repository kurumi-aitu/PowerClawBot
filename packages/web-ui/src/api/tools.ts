import type { ITools } from '@xyxandwxx/common';
import api, { type ApiResponse } from './index';



export const toolsApi = {
    // 获取所有工具
    getAll: () => api.get<any, ApiResponse<ITools[]>>('/tools'),

    // 获取单个工具
    getOne: (name: string) => api.get<any, ApiResponse<ITools>>(`/tools/${name}`),

    // 测试工具
    test: (toolName: string, args: any) =>
        api.post<any, ApiResponse>('/tools/test', { toolName, args })
};
