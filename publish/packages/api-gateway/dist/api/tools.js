import { getApiInstance } from '../client.js';
export const toolsApi = {
    // 获取所有工具
    getAll: () => getApiInstance().get('/tools'),
    // 获取单个工具
    getOne: (name) => getApiInstance().get(`/tools/${name}`),
    // 测试工具
    test: (toolName, params) => getApiInstance().post(`/tools/${toolName}/test`, params),
    // 禁用/启用工具
    disable: (name, disabled) => getApiInstance().post(`/tools/${name}/disable`, { disabled })
};
