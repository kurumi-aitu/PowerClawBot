
/**
 * 知识检索配置
 */
export interface KnowledgeRagConfig {
    /**
     * 向量数据库存储路径（原 chromaUrl）
     */
    dbPath: string;

    /**
     * 嵌入模式
     */
    embeddingMode : 'openai' | 'local' | 'modelscope' | 'huggingface';

    /**
     * 模型名称
     */
    modelName : string;

    /**
     * OpenAI API Key
     */
    openaiApiKey: string;

    /**
     * 检索时返回的最大结果数
     * @default 5
     */
    topK?: number;

    /**
     * 置信度阈值 (0-1)
     * @default 0.7
     */
    confidenceThreshold?: number;

    /**
     * 文档切割的块大小（字符数）
     * @default 1000
     */
    chunkSize?: number;

    /**
     * 切块之间的重叠字符数
     * @default 200
     */
    chunkOverlap?: number;

    /**
     * 可执行文件或者脚本入口文件路径
     */
    executePath?: string;
}
