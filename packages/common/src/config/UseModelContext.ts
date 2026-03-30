
/**
 * 使用的模型
 */
export interface UseModelContext {
    /**
     * 模型ID
     */
    id: string;
    /**
     * API密钥 以及备选密钥
     */
    apiKeys: string[];
    /**
     * 模型温度
     */
    temperature: number;
}

