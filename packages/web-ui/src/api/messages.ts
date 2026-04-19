import api, { type ApiResponse } from './index.js';
import type { HistoryMessage, SessionOverview } from '@xyxandwxx/power-claw-gateway/data';

/**
 * 消息列表响应
 */
export interface MessagesResponse {
    messages: HistoryMessage[];
    agents: Array<{
        name: string;
        description: string;
    }>;
    pagination: {
        total: number;
        limit: number;
        offset: number;
        hasMore: boolean;
    };
}

/**
 * 会话历史响应
 */
export interface SessionHistoryResponse {
    sessionId: string;
    username: string;
    timestamp: number;
}

export const messagesApi = {
    /**
     * 获取会话历史消息（分页）
     * @param sessionId 会话ID
     * @param params 查询参数
     * @returns 消息列表
     */
    getMessages: (sessionId: string, params?: {
        limit?: number;
        offset?: number;
        beforeTimestamp?: number;
    }) => api.get<any, ApiResponse<MessagesResponse>>(`/messages/${sessionId}`, { params }),

    /**
     * 获取会话概览数据
     * @param sessionId 会话ID
     * @returns 会话概览
     */
    getSessionOverview: (sessionId: string) => api.get<any, ApiResponse<SessionOverview>>(`/messages/${sessionId}/overview`),

    /**
     * 获取用户的会话历史列表
     * @returns 会话历史列表
     */
    getHistorySessions: () => api.get<any, ApiResponse<SessionHistoryResponse[]>>('/messages/history/sessions')
};
