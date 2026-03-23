import { IEmbeddings } from "../interfaces/IEmbeddings";
import { OpenAIEmbeddings } from "@langchain/openai";

export class OpenAIEmbeddingsQuery implements IEmbeddings {
    private embeddings: OpenAIEmbeddings;

    constructor(apiKey: string = process.env.OPENAI_API_KEY || "", modelName: string = "text-embedding-ada-002") {
        this.embeddings = new OpenAIEmbeddings({
            openAIApiKey: apiKey,
            modelName: modelName
        });
    }

    async embedQuery(query: string): Promise<number[]> {
        return this.embeddings.embedQuery(query);
    }

    async embedDocuments(documents: string[]): Promise<number[][]> {
        return this.embeddings.embedDocuments(documents);
    }
}
