import { ITextEmbedding } from "@xyxandwxx/common";
import { pipeline, type FeatureExtractionPipeline, env } from "@xenova/transformers";

export interface ModelscopeEmbedConfig {
    /**
     * Modelscope 模型名称或路径
     * 格式: "damo/nlp_corom_sentence-embedding_chinese-base" 或 "iic/nlp_gte_sentence-embedding_chinese-base"
     * @default "damo/nlp_corom_sentence-embedding_chinese-base"
     */
    model?: string;
    /**
     * 是否使用量化模型（更小更快）
     * @default true
     */
    quantized?: boolean;
    /**
     * 本地模型缓存目录
     */
    cacheDir?: string;
    /**
     * Modelscope 镜像地址
     * @default "https://modelscope.cn"
     */
    modelscopeUrl?: string;
}

export class ModelscopeEmbed implements ITextEmbedding {
    private extractor: FeatureExtractionPipeline | null = null;
    private model: string;
    private quantized: boolean;
    private cacheDir?: string;
    private modelscopeUrl: string;
    private initPromise: Promise<void> | null = null;

    constructor(config: ModelscopeEmbedConfig = {}) {
        this.model = config.model || "damo/nlp_corom_sentence-embedding_chinese-base";
        this.quantized = config.quantized ?? true;
        this.cacheDir = config.cacheDir;
        this.modelscopeUrl = config.modelscopeUrl || "https://modelscope.cn";
    }

    /**
     * 初始化模型（懒加载）
     */
    private async initialize(): Promise<void> {
        if (this.extractor) {
            return;
        }

        if (!this.initPromise) {
            this.initPromise = this._doInitialize();
        }

        return this.initPromise;
    }

    private async _doInitialize(): Promise<void> {
        // 设置缓存目录
        if (this.cacheDir) {
            env.cacheDir = this.cacheDir;
        }

        // 配置 Modelscope 作为模型源
        // Transformers.js 会将 filename 单独追加到模板后面
        // Modelscope 格式: https://modelscope.cn/models/{model}/resolve/master/{filename}
        env.remoteHost = this.modelscopeUrl;
        env.remotePathTemplate = "models/{model}/resolve/{revision}/";

        // 创建特征提取管道
        // dtype 参数用于控制模型精度：fp32 = 全精度，默认使用量化模型
        const options: any = this.quantized ? {} : { dtype: "fp32" };

        this.extractor = await pipeline(
            "feature-extraction",
            this.model,
            options
        ) as FeatureExtractionPipeline;
    }

    async embed(text: string): Promise<number[]> {
        await this.initialize();

        if (!this.extractor) {
            throw new Error("Model not initialized");
        }

        const output = await this.extractor(text, {
            pooling: "mean",
            normalize: true,
        });

        // 将张量转换为数组
        // output 是一个张量，tolist() 返回嵌套数组
        const result = output.tolist();

        // 对于单个文本，返回第一个元素（扁平化的嵌入向量）
        return Array.isArray(result[0]) ? result[0] : result;
    }

    async embeds(texts: string[]): Promise<number[][]> {
        await this.initialize();

        if (!this.extractor) {
            throw new Error("Model not initialized");
        }

        // 批量处理：pipeline 支持传入数组
        const output = await this.extractor(texts, {
            pooling: "mean",
            normalize: true,
        });

        // 将张量转换为数组
        return output.tolist() as number[][];
    }

    /**
     * 释放资源
     */
    async dispose(): Promise<void> {
        // Transformers.js 会自动管理资源
        this.extractor = null;
        this.initPromise = null;
    }
}