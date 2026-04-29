/**
 * 估算文本的 Token 数量
 * 中文 1:1，英文 4:1，格式开销每条 +4
 */
export function estimateTokens(text: string): number {
    const chinese = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
    const nonChinese = text.length - chinese;
    return chinese + Math.ceil(nonChinese / 4);
}
