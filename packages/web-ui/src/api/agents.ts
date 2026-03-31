import api, { type ApiResponse } from './index';

export interface Agent {
    name: string;
    describe: string;
    icon?: string;
    systemPrompt: string;
    tools?: string[];
    skills?: string[];
    models?: string[];
    temperature?: number;
}

export const agentsApi = {
    // 获取所有智能体
    getAll: () => api.get<any, ApiResponse<Agent[]>>('/agents'),

    // 获取单个智能体
    getOne: (name: string) => api.get<any, ApiResponse<Agent>>(`/agents/${name}`),

    // 创建智能体
    create: (agent: Agent) => api.post<any, ApiResponse<Agent>>('/agents', agent),

    // 更新智能体
    update: (name: string, agent: Partial<Agent>) =>
        api.put<any, ApiResponse<Agent>>(`/agents/${name}`, agent),

    // 删除智能体
    delete: (name: string) => api.delete<any, ApiResponse>(`/agents/${name}`)
};
