import { BaseMessage } from '@xyxandwxx/common';

/**
 * 估算文本的 Token 数量
 * 中文 1:1，英文 4:1
 */
export function estimateTokens(text: string): number {
    const chinese = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
    const nonChinese = text.length - chinese;
    return chinese + Math.ceil(nonChinese / 4);
}

/**
 * 估算消息列表的 Token 数量
 * 每条消息额外加 4 token 格式开销
 */
export function estimateTokensForMessages(messages: BaseMessage[]): number {
    let total = 0;
    for (const msg of messages) {
        total += estimateTokens(msg.content || '');
        total += 4;
    }
    return total;
}
