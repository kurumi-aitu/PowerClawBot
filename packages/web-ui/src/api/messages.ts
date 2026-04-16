import api, { type ApiResponse } from './index.js';

/**
 * 消息列表响应
 */
export interface MessagesResponse {
    messages: Array<{
        role: string;
        content: string;
        agent: string;
        timestamp: number;
        from?: 'user' | 'agent';
        fromAgent?: string;
    }>;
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
    }) => api.get<any, ApiResponse<MessagesResponse>>(`/messages/${sessionId}`, { params })
};
