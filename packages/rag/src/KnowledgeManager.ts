import { KnowledgeRagConfig } from './../../common/src/config/KnowledgeRagConfig';
import { IKnowledgeManager, IKnowledgeMate, IKnowledgeMateSlice } from "@xyxandwxx/common";
import { ChromaClient, Collection, IncludeEnum, Metadata } from "chromadb";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { Document } from "@langchain/core/documents";
import { v4 as uuidv4 } from "uuid";
import { IEmbeddings } from "./interfaces/IEmbeddings";
import { OpenAIEmbeddingsQuery } from "./impls/OpenAIEmbeddingsQuery";
import { LocalPythonStdioEmbeddingsQuery } from './impls/LocalPythonStdioEmbeddingsQuery';

const KNOWLEDGE_COLLECTION = "knowledge_bases";
const SLICE_COLLECTION = "knowledge_slices";

function parseKnowledgeMetadata(metadata: Metadata): IKnowledgeMate {
    return {
        id: String(metadata.id || ""),
        name: String(metadata.name || ""),
        description: String(metadata.description || ""),
        tags: JSON.parse(String(metadata.tags || "[]")),
        createdAt: Number(metadata.createdAt || 0),
        updatedAt: Number(metadata.updatedAt || 0),
        documentUrl: String(metadata.documentUrl || "")
    };
}

function parseSliceMetadata(metadata: Metadata, content: string, distance: number): IKnowledgeMateSlice {
    return {
        id: String(metadata.id || ""),
        knowledgeId: String(metadata.knowledgeId || ""),
        content: content,
        createdAt: Number(metadata.createdAt || 0),
        updatedAt: Number(metadata.updatedAt || 0),
        tags: JSON.parse(String(metadata.tags || "[]")),
        confidence: Math.max(0, Math.min(1, 1 - distance))
    };
}

export class KnowledgeManager implements IKnowledgeManager {
    private client: ChromaClient;
    private embeddings: IEmbeddings;
    private knowledgeCollection: Collection | null = null;
    private sliceCollection: Collection | null = null;
    private initialized: boolean = false;

    constructor(
        config : KnowledgeRagConfig 
    ) {
        this.client = new ChromaClient({ path: config.chromaUrl });
        this.embeddings = config.embeddingMode === 'openai' ? new OpenAIEmbeddingsQuery(config) : new LocalPythonStdioEmbeddingsQuery(config);
    }

    private async initialize(): Promise<void> {
        if (this.initialized) return;

        this.knowledgeCollection = await this.client.getOrCreateCollection({
            name: KNOWLEDGE_COLLECTION,
            metadata: { description: "Knowledge base metadata storage" }
        });

        this.sliceCollection = await this.client.getOrCreateCollection({
            name: SLICE_COLLECTION,
            metadata: { description: "Knowledge base content slices" }
        });

        this.initialized = true;
    }

    async addKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        await this.initialize();

        const now = Date.now();
        const knowledgeData: IKnowledgeMate = {
            id: knowledge.id || uuidv4(),
            name: knowledge.name,
            description: knowledge.description || "",
            tags: knowledge.tags || [],
            createdAt: knowledge.createdAt || now,
            updatedAt: now,
            documentUrl: knowledge.documentUrl || ""
        };

        await this.knowledgeCollection!.add({
            ids: [knowledgeData.id],
            metadatas: [{
                id: knowledgeData.id,
                name: knowledgeData.name,
                description: knowledgeData.description,
                tags: JSON.stringify(knowledgeData.tags),
                createdAt: knowledgeData.createdAt,
                updatedAt: knowledgeData.updatedAt,
                documentUrl: knowledgeData.documentUrl
            }],
            documents: [`${knowledgeData.name} ${knowledgeData.description}`]
        });

        if (knowledgeData.documentUrl) {
            await this.processDocument(knowledgeData);
        }

        return knowledgeData;
    }

    private async processDocument(knowledge: IKnowledgeMate): Promise<void> {
        const textSplitter = new RecursiveCharacterTextSplitter({
            chunkSize: 1000,
            chunkOverlap: 200
        });

        const doc = new Document({
            pageContent: knowledge.description,
            metadata: { source: knowledge.documentUrl }
        });

        const slices = await textSplitter.splitDocuments([doc]);
        const now = Date.now();

        const sliceIds: string[] = [];
        const sliceMetadatas: Metadata[] = [];
        const sliceDocuments: string[] = [];

        for (const slice of slices) {
            const sliceId = uuidv4();
            sliceIds.push(sliceId);
            sliceMetadatas.push({
                id: sliceId,
                knowledgeId: knowledge.id,
                createdAt: now,
                updatedAt: now,
                tags: JSON.stringify(knowledge.tags)
            });
            sliceDocuments.push(slice.pageContent);
        }

        const embeddings = await this.embeddings.embedDocuments(sliceDocuments);

        await this.sliceCollection!.add({
            ids: sliceIds,
            embeddings: embeddings,
            metadatas: sliceMetadatas,
            documents: sliceDocuments
        });
    }

    async listKnowledge(): Promise<IKnowledgeMate[]> {
        await this.initialize();

        const result = await this.knowledgeCollection!.get();

        if (!result.metadatas || result.metadatas.length === 0) {
            return [];
        }

        return result.metadatas
            .filter((metadata): metadata is Metadata => metadata !== null)
            .map(parseKnowledgeMetadata);
    }

    async deleteKnowledge(knowledgeId: string): Promise<void> {
        await this.initialize();

        await this.knowledgeCollection!.delete({
            ids: [knowledgeId]
        });

        const slices = await this.sliceCollection!.get({
            where: { knowledgeId: knowledgeId }
        });

        if (slices.ids && slices.ids.length > 0) {
            await this.sliceCollection!.delete({
                ids: slices.ids
            });
        }
    }

    async updateKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        await this.initialize();

        const existing = await this.getKnowledge(knowledge.id);
        if (!existing) {
            throw new Error(`Knowledge with id ${knowledge.id} not found`);
        }

        const now = Date.now();
        const updatedKnowledge: IKnowledgeMate = {
            ...existing,
            name: knowledge.name || existing.name,
            description: knowledge.description || existing.description,
            tags: knowledge.tags || existing.tags,
            documentUrl: knowledge.documentUrl || existing.documentUrl,
            updatedAt: now
        };

        await this.knowledgeCollection!.update({
            ids: [updatedKnowledge.id],
            metadatas: [{
                id: updatedKnowledge.id,
                name: updatedKnowledge.name,
                description: updatedKnowledge.description,
                tags: JSON.stringify(updatedKnowledge.tags),
                createdAt: updatedKnowledge.createdAt,
                updatedAt: updatedKnowledge.updatedAt,
                documentUrl: updatedKnowledge.documentUrl
            }],
            documents: [`${updatedKnowledge.name} ${updatedKnowledge.description}`]
        });

        if (knowledge.documentUrl && knowledge.documentUrl !== existing.documentUrl) {
            const oldSlices = await this.sliceCollection!.get({
                where: { knowledgeId: knowledge.id }
            });
            if (oldSlices.ids && oldSlices.ids.length > 0) {
                await this.sliceCollection!.delete({
                    ids: oldSlices.ids
                });
            }
            await this.processDocument(updatedKnowledge);
        }

        return updatedKnowledge;
    }

    async getKnowledge(knowledgeId: string): Promise<IKnowledgeMate> {
        await this.initialize();

        const result = await this.knowledgeCollection!.get({
            ids: [knowledgeId]
        });

        if (!result.metadatas || result.metadatas.length === 0 || result.metadatas[0] === null) {
            throw new Error(`Knowledge with id ${knowledgeId} not found`);
        }

        return parseKnowledgeMetadata(result.metadatas[0]);
    }

    async queryKnowledges(query: string, topK: number = 5): Promise<IKnowledgeMateSlice[]> {
        await this.initialize();

        const queryEmbedding = await this.embeddings.embedQuery(query);

        const result = await this.sliceCollection!.query({
            queryEmbeddings: [queryEmbedding],
            nResults: topK,
            include: [IncludeEnum.documents, IncludeEnum.metadatas, IncludeEnum.distances]
        });

        if (!result.metadatas || result.metadatas.length === 0 || !result.metadatas[0]) {
            return [];
        }

        const slices: IKnowledgeMateSlice[] = [];
        const metadatas = result.metadatas[0];
        const documents = result.documents?.[0] || [];
        const distances = result.distances?.[0] || [];

        for (let i = 0; i < metadatas.length; i++) {
            const metadata = metadatas[i];
            if (!metadata) continue;

            slices.push(parseSliceMetadata(metadata, documents[i] || "", distances[i] || 0));
        }

        return slices.sort((a, b) => b.confidence - a.confidence);
    }
}
