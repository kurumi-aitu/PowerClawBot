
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
     * 外部 Stdio 程序配置
     */
    stdioConfig? : {
        /**
         * 运行方式
         */
        runAs : 'python' | 'node';
        /**
         * 运行参数
         */
        args : string[];
        /**
         * 可执行文件或者脚本入口文件路径
         */
        executePath : string;
        /**
         * 追加的环境变量路径 如 pyhthon.exe npm npx 等
         */
        PATH? : string;
    }
}
