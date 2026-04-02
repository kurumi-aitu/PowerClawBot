import axios from 'axios';

/**
 * URL 内容抓取工具
 */
export class UrlFetcher {
    /**
     * 从 URL 抓取内容
     * @param url - 目标 URL
     * @param timeout - 超时时间（毫秒），默认 30 秒
     * @returns 抓取到的文本内容
     */
    static async fetchContent(url: string, timeout: number = 30000): Promise<string> {
        try {
            const response = await axios.get(url, {
                timeout,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                },
                maxRedirects: 5,
                responseType: 'text'
            });

            if (response.status !== 200) {
                throw new Error(`Failed to fetch URL: HTTP ${response.status}`);
            }

            return response.data;
        } catch (error: any) {
            if (error.code === 'ECONNABORTED') {
                throw new Error(`Request timeout after ${timeout}ms`);
            }
            if (error.response) {
                throw new Error(`HTTP ${error.response.status}: ${error.response.statusText}`);
            }
            if (error.request) {
                throw new Error('Network error: No response received');
            }
            throw new Error(`Failed to fetch URL: ${error.message}`);
        }
    }

    /**
     * 验证 URL 格式
     * @param url - 待验证的 URL
     * @returns 是否为合法 URL
     */
    static isValidUrl(url: string): boolean {
        try {
            const urlObj = new URL(url);
            return urlObj.protocol === 'http:' || urlObj.protocol === 'https:';
        } catch {
            return false;
        }
    }
}
