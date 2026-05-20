import { getApiInstance } from '../client.js';
export const agentsApi = {
    // 获取所有智能体
    getAll: () => getApiInstance().get('/agents'),
    // 获取单个智能体
    getOne: (name) => getApiInstance().get(`/agents/${name}`),
    // 创建智能体
    create: (agent) => getApiInstance().post('/agents', agent),
    // 更新智能体
    update: (name, agent) => getApiInstance().put(`/agents/${name}`, agent),
    // 删除智能体
    delete: (name) => getApiInstance().delete(`/agents/${name}`),
    // 禁用/启用智能体
    disable: (name, disabled) => getApiInstance().post(`/agents/${name}/disable`, { disabled }),
    // 批量禁用/启用智能体
    batchDisable: (names, disabled) => getApiInstance().post('/agents/batch/disable', { names, disabled }),
    // 批量删除智能体
    batchDelete: (names) => getApiInstance().post('/agents/batch/delete', { names }),
    // 克隆智能体
    clone: (name, newName) => getApiInstance().post(`/agents/${name}/clone`, { newName })
};
// 智能体组相关 API
export const agentGroupsApi = {
    // 获取所有组
    getAll: () => getApiInstance().get('/agents/groups/list'),
    // 创建组
    create: (name, describe, entryAgent) => getApiInstance().post('/agents/groups/create', { name, describe, entryAgent }),
    // 更新组信息（全量更新）
    update: (name, data) => getApiInstance().put(`/agents/groups/${encodeURIComponent(name)}`, data),
    // 更新组描述
    updateDescription: (name, describe) => getApiInstance().patch(`/agents/groups/${encodeURIComponent(name)}/description`, { describe }),
    // 更新入口智能体
    updateEntryAgent: (name, entryAgent) => getApiInstance().patch(`/agents/groups/${encodeURIComponent(name)}/entry-agent`, { entryAgent }),
    // 删除组
    delete: (name) => getApiInstance().delete(`/agents/groups/${encodeURIComponent(name)}`),
    // 批量删除组
    batchDelete: (names) => getApiInstance().post('/agents/groups/batch/delete', { names }),
    // 重命名组
    rename: (name, newName) => getApiInstance().put(`/agents/groups/${encodeURIComponent(name)}/rename`, { newName }),
    // 获取组成员
    getMembers: (name) => getApiInstance().get(`/agents/groups/${encodeURIComponent(name)}/members`),
    // 添加成员到组
    addMember: (groupName, agentName) => getApiInstance().post(`/agents/groups/${encodeURIComponent(groupName)}/members`, { agentName }),
    // 从组移除成员
    removeMember: (groupName, agentName) => getApiInstance().delete(`/agents/groups/${encodeURIComponent(groupName)}/members/${encodeURIComponent(agentName)}`),
    // 导出组
    export: (groupName) => getApiInstance().get(`/agents/groups/${encodeURIComponent(groupName)}/export`, {
        responseType: 'blob'
    }),
    // 检查导入冲突
    checkImport: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return getApiInstance().post('/agents/groups/import/check', formData, {
            headers: {
                'Content-Type': 'multipart/form-data'
            }
        });
    },
    // 导入组
    import: (file, overwrite) => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('overwrite', String(overwrite));
        return getApiInstance().post('/agents/groups/import', formData, {
            headers: {
                'Content-Type': 'multipart/form-data'
            }
        });
    }
};
