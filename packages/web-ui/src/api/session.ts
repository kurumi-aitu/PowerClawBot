import api, { type ApiResponse } from './index.js';

export interface SessionOverview {
    tokens?: number;
    startTime: number;
    endTime: number;
    useModels?: Array<{
        id: string;
        temperature?: number;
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
        useModels?: Array<{
            id: string;
            temperature?: number;
        }>;
        messagesCount: number;
    }>;
}

export const sessionApi = {
    /**
     * 获取当前 session 概览数据
     */
    getSessionOverview: () => api.get<any, ApiResponse<SessionOverview | null>>('/session/current')
};
