import { ITextEmbedding } from "@xyxandwxx/common";
import OpenAI from "openai";

export interface OpenAIEmbedConfig {
    apiKey?: string;
    baseURL?: string;
    model?: string;
}

export class OpenAIEmbed implements ITextEmbedding {
    private client: OpenAI;
    private model: string;

    constructor(config: OpenAIEmbedConfig = {}) {
        this.client = new OpenAI({
            apiKey: config.apiKey || process.env.OPENAI_API_KEY,
            baseURL: config.baseURL,
        });
        this.model = config.model || "text-embedding-3-small";
    }

    async embed(text: string): Promise<number[]> {
        const response = await this.client.embeddings.create({
            model: this.model,
            input: text,
            encoding_format: "float",
        });

        return response.data[0].embedding;
    }

    async embeds(texts: string[]): Promise<number[][]> {
        const response = await this.client.embeddings.create({
            model: this.model,
            input: texts,
            encoding_format: "float",
        });

        return response.data.map(item => item.embedding);
    }
}
