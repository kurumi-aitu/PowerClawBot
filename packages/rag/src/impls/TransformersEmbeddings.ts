import { IEmbeddings } from "../interfaces/IEmbeddings";
import { pipeline, env } from "@xenova/transformers";

/**
 * 使用 Transformers.js 实现的嵌入模型
 * 从本地加载模型
 */
export class TransformersEmbeddings implements IEmbeddings {
    private embedder: any;
    private modelName: string;

    constructor(modelName: string = "Xenova/all-MiniLM-L6-v2") {
        this.modelName = modelName;
        // 设置本地模型缓存目录
        env.cacheDir = "./models";
    }

    private async initialize(): Promise<void> {
        if (!this.embedder) {
            this.embedder = await pipeline("feature-extraction", this.modelName, {
                quantized: true,
                progress_callback: (progress: any) => {
                    console.log(`加载模型: ${Math.round(progress * 100)}%`);
                }
            });
        }
    }

    async embedQuery(query: string): Promise<number[]> {
        await this.initialize();

        const result = await this.embedder(query, {
            pooling: "mean",
            normalize: true
        });

        return Array.from(result.data);
    }

    async embedDocuments(documents: string[]): Promise<number[][]> {
        await this.initialize();

        const embeddings: number[][] = [];

        for (const doc of documents) {
            const embedding = await this.embedQuery(doc);
            embeddings.push(embedding);
        }

        return embeddings;
    }
}
