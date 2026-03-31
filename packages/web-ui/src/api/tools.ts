import api, { ApiResponse } from './index';

export interface Tool {
    name: string;
    describe: string;
    params: any;
    toolLibrary: string;
}

export const toolsApi = {
    // 获取所有工具
    getAll: () => api.get<any, ApiResponse<Tool[]>>('/tools'),

    // 获取单个工具
    getOne: (name: string) => api.get<any, ApiResponse<Tool>>(`/tools/${name}`),

    // 测试工具
    test: (toolName: string, args: any) =>
        api.post<any, ApiResponse>('/tools/test', { toolName, args })
};
