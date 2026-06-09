import { getApiInstance } from '../client.js';
import type { ApiResponse } from '../client.js';
import type { SessionOverview } from '../types/gateway.js';

export const sessionApi = {
    /**
     * 获取当前 session 概览数据
     */
    getSessionOverview: () =>
        getApiInstance().get<any, ApiResponse<SessionOverview | null>>('/session/current'),

    /**
     * 删除指定会话（同时删除本地文件）
     * @param sessionId 会话ID
     */
    deleteSession: (sessionId: string) =>
        getApiInstance().delete<any, ApiResponse<null>>(`/session/${sessionId}`),

    /**
     * 修改会话标题
     * @param sessionId 会话ID
     * @param title 新标题
     */
    updateSessionTitle: (sessionId: string, title: string) =>
        getApiInstance().put<any, ApiResponse<null>>(`/session/${sessionId}/title`, { title })
};
