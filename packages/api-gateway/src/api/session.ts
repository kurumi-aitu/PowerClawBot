import { getApiInstance } from '../client.js';
import type { ApiResponse } from '../client.js';
import type { SessionOverview } from '../types/gateway.js';

export const sessionApi = {
    /**
     * 获取当前 session 概览数据
     */
    getSessionOverview: () =>
        getApiInstance().get<any, ApiResponse<SessionOverview | null>>('/session/current')
};
