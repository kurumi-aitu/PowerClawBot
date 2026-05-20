import { getApiInstance } from '../client.js';
export const messagesApi = {
    /**
     * 获取会话历史消息（分页）
     * @param sessionId 会话ID
     * @param params 查询参数
     * @returns 消息列表
     */
    getMessages: (sessionId, params) => getApiInstance().get(`/messages/${sessionId}`, { params }),
    /**
     * 获取会话概览数据
     * @param sessionId 会话ID
     * @returns 会话概览
     */
    getSessionOverview: (sessionId) => getApiInstance().get(`/messages/${sessionId}/overview`),
    /**
     * 获取用户的会话历史列表
     * @returns 会话历史列表
     */
    getHistorySessions: () => getApiInstance().get('/messages/history/sessions'),
    /**
     * 删除指定会话中的某条消息
     * @param sessionId 会话ID
     * @param messageId 消息ID
     * @returns 删除结果
     */
    deleteMessage: (sessionId, messageId) => getApiInstance().delete(`/messages/${sessionId}/${messageId}`)
};
