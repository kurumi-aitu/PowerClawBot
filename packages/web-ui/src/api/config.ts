import type { PowerClawConfig } from '@xyxandwxx/common';
import api, { type ApiResponse } from './index.js';

export const configApi = {
    /**
     * 获取配置
     * @returns      配置
     */
    get: () => api.get<any, ApiResponse<PowerClawConfig>>('/config'),

    /**
     * 更新配置
     * @param config 配置
     * @returns      配置
     */
    update: (config: Partial<PowerClawConfig>) => api.put<any, ApiResponse<PowerClawConfig>>('/config', config)
};
