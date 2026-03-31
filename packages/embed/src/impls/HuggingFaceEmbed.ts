import { ITextEmbedding } from "@xyxandwxx/common";
import { pipeline, type FeatureExtractionPipeline } from "@xenova/transformers";

export interface HuggingFaceEmbedConfig {
    /**
     * 模型名称或路径
     * @default "Xenova/all-MiniLM-L6-v2"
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
}

export class HuggingFaceEmbed implements ITextEmbedding {
    private extractor: FeatureExtractionPipeline | null = null;
    private model: string;
    private quantized: boolean;
    private cacheDir?: string;
    private initPromise: Promise<void> | null = null;

    constructor(config: HuggingFaceEmbedConfig = {}) {
        this.model = config.model || "Xenova/all-MiniLM-L6-v2";
        this.quantized = config.quantized ?? true;
        this.cacheDir = config.cacheDir;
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
            process.env.TRANSFORMERS_CACHE = this.cacheDir;
        }

        // 创建特征提取管道
        this.extractor = await pipeline("feature-extraction", this.model, {
            quantized: this.quantized,
        });
    }

    /**
     * 对文本进行平均池化
     */
    private meanPooling(output: any): number[] {
        const embeddings = output.tolist()[0];
        const dim = embeddings[0].length;
        const result = new Array(dim).fill(0);

        // 计算平均值
        for (const embedding of embeddings) {
            for (let i = 0; i < dim; i++) {
                result[i] += embedding[i];
            }
        }

        // 归一化
        const len = embeddings.length;
        for (let i = 0; i < dim; i++) {
            result[i] /= len;
        }

        return result;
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

        // 返回嵌入向量
        return Array.from(output.data);
    }

    async embeds(texts: string[]): Promise<number[][]> {
        await this.initialize();

        if (!this.extractor) {
            throw new Error("Model not initialized");
        }

        // 批量处理
        const results: number[][] = [];
        for (const text of texts) {
            const embedding = await this.embed(text);
            results.push(embedding);
        }

        return results;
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
