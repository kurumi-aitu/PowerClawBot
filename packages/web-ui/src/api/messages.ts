import api, { type ApiResponse } from './index.js';
import { MessageRole } from '@xyxandwxx/common/enums';

/**
 * 消息列表响应
 */
export interface MessagesResponse {
    messages: Array<{
        role: MessageRole;
        content: string;
        agent?: string;
        timestamp: number;
        reasonContent?: string;
        id: string;
        fromAgent?: string;
        toAgent?: string;
        callFunctions?: Array<{
            name: string;
            arguments: string;
            success: boolean;
            result?: string;
        }>;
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

export interface SessionOverviewResponse {
    tokens?: number;
    startTime: number;
    endTime: number;
    usedModels?: Array<{
        modelId: string;
        tokensUsage: {
            promptTokens: number;
            completionTokens: number;
            totalTokens: number;
        };
    }>;
    workspaceDir?: string;
    agentContexts: Array<{
        agent: {
            name: string;
            describe: string;
        } | null;
        tokens?: number;
        tokensUsage?: {
            promptTokens: number;
            completionTokens: number;
            totalTokens: number;
        };
        startTime?: number;
        endTime?: number;
        messagesCount: number;
        toolUsage?: {
            totals: number;
            success: Record<string, number>;
            fail: Record<string, number>;
        };
        skillUsage?: {
            totals: number;
            success: Record<string, number>;
            fail: Record<string, number>;
        };
    }>;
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
    getSessionOverview: (sessionId: string) => api.get<any, ApiResponse<SessionOverviewResponse>>(`/messages/${sessionId}/overview`)
};
