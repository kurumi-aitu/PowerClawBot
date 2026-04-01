import crypto from 'crypto';

/**
 * 计算字符串的 SHA256 哈希值
 * @param content 要计算哈希的内容
 * @returns 十六进制格式的哈希字符串
 */
export function computeHash(content: string): string {
    return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}
