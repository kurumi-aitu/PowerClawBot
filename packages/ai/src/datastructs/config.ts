 export interface AIModelConfig {
    /**
     * API密钥
     */
    apiKey: string;
    /**
     * API基础URL
     */
    baseURL: string;
    /**
     * 模型名称
     */
    model: string;
    /**
     * 系统提示
     */
    systemPrompt?: string;
}