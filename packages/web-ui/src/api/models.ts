import type { ModelInfo, UseModelContext } from '@xyxandwxx/common';
import api, { type ApiResponse } from './index.js';


export const modelsApi = {
    // 获取所有支持的模型
    getAll: () => api.get<any, ApiResponse<ModelInfo[]>>('/models'),

    // 获取当前使用的模型配置
    getContext: () => api.get<any, ApiResponse<UseModelContext[]>>('/models/context'),

    // 更新模型配置
    updateContext: (context: UseModelContext[]) =>
        api.put<any, ApiResponse<UseModelContext[]>>('/models/context', context),

    // 新增自定义模型
    create: (model: Partial<ModelInfo>) =>
        api.post<any, ApiResponse<ModelInfo>>('/models', model),

    // 删除模型
    delete: (modelId: string) =>
        api.delete<any, ApiResponse<void>>(`/models/${modelId}`)
};
