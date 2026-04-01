import { KnowledgeRagConfig } from './../../common/src/config/KnowledgeRagConfig';
import { IKnowledgeManager, IKnowledgeMate, IKnowledgeMateSlice, ITextEmbedding, knowledgeManagerId, PowerClawConfig, powerClawConfigId, textEmbeddingId } from "@xyxandwxx/common";
import { ChromaClient, Collection, IncludeEnum, Metadata } from "chromadb";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { v4 as uuidv4 } from "uuid";
import { IEmbeddings } from "./interfaces/IEmbeddings";
import { autoWired, paramInject } from '@xyxandwxx/autofac';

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
    /**
     * 知识库配置信息
     */
    private knowledgeRagConfig: KnowledgeRagConfig;
    /**
     * 文本嵌入器
     */
    @autoWired(textEmbeddingId)
    private textEmbedding : ITextEmbedding | undefined;
    /**
     * 知识库管理器
     * @param config PowerClaw 配置信息
     */    
    constructor(@paramInject(powerClawConfigId) private config: PowerClawConfig) {
        this.knowledgeRagConfig = this.config.knowledgeRagConfig;   
    }

    addKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        throw new Error('Method not implemented.');
    }
    listKnowledge(): Promise<IKnowledgeMate[]> {
        throw new Error('Method not implemented.');
    }
    deleteKnowledge(knowledgeId: string): Promise<void> {
        throw new Error('Method not implemented.');
    }
    updateKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        throw new Error('Method not implemented.');
    }
    getKnowledge(knowledgeId: string): Promise<IKnowledgeMate> {
        throw new Error('Method not implemented.');
    }
    queryKnowledges(query: string): Promise<IKnowledgeMateSlice[]> {
        throw new Error('Method not implemented.');
    }
    
    

    
}
