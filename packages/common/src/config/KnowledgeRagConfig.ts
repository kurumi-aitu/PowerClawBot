
/**
 * 知识检索配置
 */
export interface KnowledgeRagConfig {
    /**
     * ChromaDB URL
     */
    chromaUrl: string;
    /**
     * 嵌入模式
     */
    embeddingMode : 'openai' | 'local';

    /**
     * 模型名称
     */
    modelName : string;

    /**
     * OpenAI API Key
     */
    openaiApiKey: string;

}
