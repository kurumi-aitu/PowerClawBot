import type { PowerClawConfig } from '@xyxandwxx/common';
import { getApiInstance } from '../client.js';
import type { ApiResponse } from '../client.js';

export const configApi = {
    /**
     * 获取配置
     * @returns 配置
     */
    get: () => getApiInstance().get<any, ApiResponse<PowerClawConfig>>('/config'),

    /**
     * 更新配置
     * @param config 配置
     * @returns 配置
     */
    update: (config: Partial<PowerClawConfig>) =>
        getApiInstance().put<any, ApiResponse<PowerClawConfig>>('/config', config)
};
