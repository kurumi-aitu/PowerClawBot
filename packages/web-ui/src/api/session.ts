import api, { type ApiResponse } from './index.js';
import type { SessionOverview } from '@xyxandwxx/power-claw-gateway/data';

export const sessionApi = {
    /**
     * 获取当前 session 概览数据
     */
    getSessionOverview: () => api.get<any, ApiResponse<SessionOverview | null>>('/session/current')
};
