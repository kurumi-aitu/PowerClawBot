import { getApiInstance } from '../client.js';
export const sessionApi = {
    /**
     * 获取当前 session 概览数据
     */
    getSessionOverview: () => getApiInstance().get('/session/current')
};
