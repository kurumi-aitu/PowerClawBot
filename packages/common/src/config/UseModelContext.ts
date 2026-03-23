
/**
 * 使用的模型
 */
export interface ModelItem {

    /**
     * 模型ID
     */
    id: string;

    /**
     * API密钥 以及备选密钥
     */
    apiKeys : string[];
    
}

/**
 * 模型上下文
 */
export interface UseModelContext {

    /**
     * 使用的模型列表
     */
    useModels: ModelItem[];

    /**
     * 模型温度
     */
    temperature: number;
}

