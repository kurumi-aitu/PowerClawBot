import api, { ApiResponse } from './index';

export interface Config {
    rootDir: string;
    knowledgeRagConfig: {
        chromaUrl: string;
        embeddingMode: string;
        modelName: string;
        openaiApiKey: string;
    };
    systemRuntimeInfo: {
        host: string;
        platform: string;
        arch: string;
    };
}

export const configApi = {
    // 获取配置
    get: () => api.get<any, ApiResponse<Config>>('/config'),

    // 更新配置
    update: (config: Partial<Config>) => api.put<any, ApiResponse<Config>>('/config', config)
};
