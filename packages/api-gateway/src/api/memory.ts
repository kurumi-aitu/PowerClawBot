import { getApiInstance, ApiResponse } from '../client.js';
import type { LongTermMemory, IAgent } from '@xyxandwxx/common';

export const memoryApi = {
    /**
     * 获取用户的所有长期记忆列表（不含 content）
     */
    getAll: () =>
        getApiInstance().get<any, ApiResponse<LongTermMemory[]>>(`/memory`),

    /**
     * 获取长期记忆详情
     */
    getDetail: (id: string) =>
        getApiInstance().get<any, ApiResponse<{ id: string; content: string }>>(`/memory/${id}`),

    /**
     * 根据用户输入回忆相关记忆
     */
    rememory: (data: { agent: IAgent; userMessage: string }) =>
        getApiInstance().post<any, ApiResponse<string>>('/memory/rememory', data),
};
