import type { ModelInfo, UseModelContext } from '@xyxandwxx/common';
import { getApiInstance } from '../client.js';
import type { ApiResponse } from '../client.js';

export const modelsApi = {
    // 获取所有支持的模型
    getAll: () => getApiInstance().get<any, ApiResponse<ModelInfo[]>>('/models'),

    // 获取当前使用的模型配置
    getContext: () => getApiInstance().get<any, ApiResponse<UseModelContext[]>>('/models/context'),

    // 更新模型配置
    updateContext: (context: UseModelContext[]) =>
        getApiInstance().put<any, ApiResponse<UseModelContext[]>>('/models/context', context),

    // 新增自定义模型
    create: (model: Partial<ModelInfo>) =>
        getApiInstance().post<any, ApiResponse<ModelInfo>>('/models', model),

    // 更新模型信息
    update: (modelId: string, updates: Partial<ModelInfo>) =>
        getApiInstance().put<any, ApiResponse<ModelInfo>>(`/models/${modelId}`, updates),

    // 删除模型
    delete: (modelId: string) =>
        getApiInstance().delete<any, ApiResponse<void>>(`/models/${modelId}`),

    // 为指定模型添加 API Key
    addApiKey: (modelId: string, apiKey: string) =>
        getApiInstance().post<any, ApiResponse<void>>(`/models/context/${modelId}/apikeys`, { apiKey }),

    // 删除指定模型的 API Key
    removeApiKey: (modelId: string, apiKey: string) =>
        getApiInstance().delete<any, ApiResponse<void>>(`/models/context/${modelId}/apikeys`, { data: { apiKey } })
};
