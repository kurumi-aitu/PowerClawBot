import { getApiInstance } from '../client.js';
export const configApi = {
    /**
     * 获取配置
     * @returns 配置
     */
    get: () => getApiInstance().get('/config'),
    /**
     * 更新配置
     * @param config 配置
     * @returns 配置
     */
    update: (config) => getApiInstance().put('/config', config)
};
