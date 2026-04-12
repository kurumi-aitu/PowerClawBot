import type { IAgent, AgentGroup } from '@xyxandwxx/common';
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

// 智能体组相关 API
export const agentGroupsApi = {
    // 获取所有组
    getAll: () => api.get<any, ApiResponse<AgentGroup[]>>('/agents/groups/list'),

    // 创建组
    create: (name: string) => api.post<any, ApiResponse<AgentGroup>>('/agents/groups/create', { name }),

    // 删除组
    delete: (name: string) => api.delete<any, ApiResponse>(`/agents/groups/${name}`),

    // 重命名组
    rename: (name: string, newName: string) =>
        api.put<any, ApiResponse<AgentGroup>>(`/agents/groups/${name}/rename`, { newName }),

    // 获取组成员
    getMembers: (name: string) => api.get<any, ApiResponse<string[]>>(`/agents/groups/${name}/members`),

    // 添加成员到组
    addMember: (groupName: string, agentName: string) =>
        api.post<any, ApiResponse<AgentGroup>>(`/agents/groups/${groupName}/members`, { agentName }),

    // 从组移除成员
    removeMember: (groupName: string, agentName: string) =>
        api.delete<any, ApiResponse<AgentGroup>>(`/agents/groups/${groupName}/members/${agentName}`)
};
