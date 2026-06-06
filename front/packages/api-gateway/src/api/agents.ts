import type { IAgent, AgentGroup } from '../types/common-interfaces.js';
import { getApiInstance } from '../client.js';
import type { ApiResponse } from '../client.js';

export const agentsApi = {
    // 获取所有智能体
    getAll: () => getApiInstance().get<any, ApiResponse<IAgent[]>>('/agents'),

    // 获取单个智能体
    getOne: (name: string) => getApiInstance().get<any, ApiResponse<IAgent>>(`/agents/${name}`),

    // 创建智能体
    create: (agent: IAgent) => getApiInstance().post<any, ApiResponse<IAgent>>('/agents', agent),

    // 更新智能体
    update: (name: string, agent: Partial<IAgent>) =>
        getApiInstance().put<any, ApiResponse<IAgent>>(`/agents/${name}`, agent),

    // 删除智能体
    delete: (name: string) => getApiInstance().delete<any, ApiResponse>(`/agents/${name}`),

    // 禁用/启用智能体
    disable: (name: string, disabled: boolean) =>
        getApiInstance().post<any, ApiResponse>(`/agents/${name}/disable`, { disabled }),

    // 批量禁用/启用智能体
    batchDisable: (names: string[], disabled: boolean) =>
        getApiInstance().post<any, ApiResponse>('/agents/batch/disable', { names, disabled }),

    // 批量删除智能体
    batchDelete: (names: string[]) =>
        getApiInstance().post<any, ApiResponse>('/agents/batch/delete', { names }),

    // 克隆智能体
    clone: (name: string, newName: string) =>
        getApiInstance().post<any, ApiResponse<IAgent>>(`/agents/${name}/clone`, { newName })
};

// 智能体组相关 API
export const agentGroupsApi = {
    // 获取所有组
    getAll: () => getApiInstance().get<any, ApiResponse<AgentGroup[]>>('/agents/groups/list'),

    // 创建组
    create: (name: string, describe?: string, entryAgent?: string) =>
        getApiInstance().post<any, ApiResponse<AgentGroup>>('/agents/groups/create', { name, describe, entryAgent }),

    // 更新组信息（全量更新）
    update: (name: string, data: Partial<Pick<AgentGroup, 'name' | 'describe' | 'entryAgent'>>) =>
        getApiInstance().put<any, ApiResponse<AgentGroup>>(`/agents/groups/${encodeURIComponent(name)}`, data),

    // 更新组描述
    updateDescription: (name: string, describe: string) =>
        getApiInstance().patch<any, ApiResponse<AgentGroup>>(`/agents/groups/${encodeURIComponent(name)}/description`, { describe }),

    // 更新入口智能体
    updateEntryAgent: (name: string, entryAgent: string) =>
        getApiInstance().patch<any, ApiResponse<AgentGroup>>(`/agents/groups/${encodeURIComponent(name)}/entry-agent`, { entryAgent }),

    // 删除组
    delete: (name: string) => getApiInstance().delete<any, ApiResponse>(`/agents/groups/${encodeURIComponent(name)}`),

    // 批量删除组
    batchDelete: (names: string[]) =>
        getApiInstance().post<any, ApiResponse>('/agents/groups/batch/delete', { names }),

    // 重命名组
    rename: (name: string, newName: string) =>
        getApiInstance().put<any, ApiResponse<AgentGroup>>(`/agents/groups/${encodeURIComponent(name)}/rename`, { newName }),

    // 获取组成员
    getMembers: (name: string) =>
        getApiInstance().get<any, ApiResponse<string[]>>(`/agents/groups/${encodeURIComponent(name)}/members`),

    // 添加成员到组
    addMember: (groupName: string, agentName: string) =>
        getApiInstance().post<any, ApiResponse<AgentGroup>>(`/agents/groups/${encodeURIComponent(groupName)}/members`, { agentName }),

    // 从组移除成员
    removeMember: (groupName: string, agentName: string) =>
        getApiInstance().delete<any, ApiResponse<AgentGroup>>(`/agents/groups/${encodeURIComponent(groupName)}/members/${encodeURIComponent(agentName)}`),

    // 导出组
    export: (groupName: string) =>
        getApiInstance().get(`/agents/groups/${encodeURIComponent(groupName)}/export`, {
            responseType: 'blob'
        }),

    // 检查导入冲突
    checkImport: (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        return getApiInstance().post<any, ApiResponse<{
            hasConflict: boolean;
            groupName?: string;
            groupExists?: boolean;
            conflictingAgents: string[];
            conflictingSkills: string[];
        }>>('/agents/groups/import/check', formData, {
            headers: {
                'Content-Type': 'multipart/form-data'
            }
        });
    },

    // 导入组
    import: (file: File, overwrite: boolean) => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('overwrite', String(overwrite));
        return getApiInstance().post<any, ApiResponse>('/agents/groups/import', formData, {
            headers: {
                'Content-Type': 'multipart/form-data'
            }
        });
    }
};
