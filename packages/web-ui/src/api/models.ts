import type { ModelInfo, UseModelContext } from '@xyxandwxx/common';
import api, { type ApiResponse } from './index';


export const modelsApi = {
    // 获取所有支持的模型
    getAll: () => api.get<any, ApiResponse<ModelInfo[]>>('/models'),

    // 获取当前使用的模型配置
    getContext: () => api.get<any, ApiResponse<UseModelContext[]>>('/models/context'),

    // 更新模型配置
    updateContext: (context: UseModelContext[]) =>
        api.put<any, ApiResponse<UseModelContext[]>>('/models/context', context)
};
