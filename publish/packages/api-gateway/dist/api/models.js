import { getApiInstance } from '../client.js';
export const modelsApi = {
    // 获取所有支持的模型
    getAll: () => getApiInstance().get('/models'),
    // 获取当前使用的模型配置
    getContext: () => getApiInstance().get('/models/context'),
    // 更新模型配置
    updateContext: (context) => getApiInstance().put('/models/context', context),
    // 新增自定义模型
    create: (model) => getApiInstance().post('/models', model),
    // 更新模型信息
    update: (modelId, updates) => getApiInstance().put(`/models/${modelId}`, updates),
    // 删除模型
    delete: (modelId) => getApiInstance().delete(`/models/${modelId}`)
};
