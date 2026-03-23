import { KnowledgeRagConfig } from "@xyxandwxx/common/src/config/KnowledgeRagConfig";
import { IEmbeddings } from "../interfaces/IEmbeddings";
import { OpenAIEmbeddings } from "@langchain/openai";

export class OpenAIEmbeddingsQuery implements IEmbeddings {
    private embeddings: OpenAIEmbeddings;

    constructor(config: KnowledgeRagConfig) {
        this.embeddings = new OpenAIEmbeddings({
            openAIApiKey: config.openaiApiKey,
            modelName: config.modelName
        });
    }

    async embedQuery(query: string): Promise<number[]> {
        return this.embeddings.embedQuery(query);
    }

    async embedDocuments(documents: string[]): Promise<number[][]> {
        return this.embeddings.embedDocuments(documents);
    }
}
