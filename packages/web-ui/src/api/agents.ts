import type { IAgent } from '@xyxandwxx/common';
import api, { type ApiResponse } from './index.js';


export const agentsApi = {
    // 获取所有智能体
    getAll: () => api.get<any, ApiResponse<IAgent[]>>('/agents'),

    // 获取单个智能体
    getOne: (name: string) => api.get<any, ApiResponse<IAgent>>(`/agents/${name}`),

    // 创建智能体
    create: (agent: IAgent) => api.post<any, ApiResponse<IAgent>>('/agents', agent),

    // 更新智能体
    update: (name: string, agent: Partial<IAgent>) =>
        api.put<any, ApiResponse<IAgent>>(`/agents/${name}`, agent),

    // 删除智能体
    delete: (name: string) => api.delete<any, ApiResponse>(`/agents/${name}`),

    // 禁用/启用智能体
    disable: (name: string, disabled: boolean) =>
        api.post<any, ApiResponse>(`/agents/${name}/disable`, { disabled })
};
