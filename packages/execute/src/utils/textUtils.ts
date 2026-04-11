/**
 * 文本处理工具函数
 */

/**
 * 截断字符串并添加省略号
 * @param text 原始文本
 * @param maxChars 最大字符数
 * @returns 截断后的文本
 */
export function truncateText(text: string, maxChars: number): string {
    if (!text || text.length <= maxChars) {
        return text;
    }
    return text.substring(0, maxChars) + '...';
}

/**
 * 将任意值转换为字符串并截断
 * @param value 任意值
 * @param maxChars 最大字符数
 * @returns 截断后的字符串
 */
export function truncateValue(value: any, maxChars: number): string {
    let text: string;
    if (value === undefined || value === null) {
        text = '';
    } else if (typeof value === 'string') {
        text = value;
    } else {
        text = JSON.stringify(value);
    }
    return truncateText(text, maxChars);
}
