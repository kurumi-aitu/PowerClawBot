import { KnowledgeRagConfig } from './../../common/src/config/KnowledgeRagConfig';
import {
    IKnowledgeManager,
    IKnowledgeMate,
    IKnowledgeMateSlice,
    ITextEmbedding,
    textEmbeddingId,
    PowerClawConfig,
    powerClawConfigId
} from "@xyxandwxx/common";
import { autoWired, paramInject } from '@xyxandwxx/autofac';
import { v4 as uuidv4 } from "uuid";
import { connect, Connection, Table } from "vectordb";
import { RecursiveTextSplitter } from "./utils/RecursiveTextSplitter";
import { computeHash } from "./utils/hash";
import {
    KnowledgeNotFoundError,
    InvalidKnowledgeError,
    EmbeddingError,
    DatabaseError
} from "./errors/KnowledgeErrors";

const KNOWLEDGE_COLLECTION = "knowledge_bases";
const SLICE_COLLECTION = "knowledge_slices";

export class KnowledgeManager implements IKnowledgeManager {
    /**
     * 知识库配置信息
     */
    private knowledgeRagConfig: KnowledgeRagConfig;

    /**
     * 文本嵌入器
     */
    @autoWired(textEmbeddingId)
    private textEmbedding: ITextEmbedding | undefined;

    /**
     * LanceDB 数据库连接
     */
    private db: Connection | null = null;

    /**
     * 知识库表
     */
    private knowledgeTable: Table | null = null;

    /**
     * 切片表
     */
    private sliceTable: Table | null = null;

    /**
     * 文本分割器
     */
    private textSplitter: RecursiveTextSplitter;

    /**
     * 初始化标志
     */
    private initialized: boolean = false;

    /**
     * 知识库管理器
     * @param config PowerClaw 配置信息
     */
    constructor(@paramInject(powerClawConfigId) private config: PowerClawConfig) {
        this.knowledgeRagConfig = this.config.knowledgeRagConfig;

        // 验证配置
        this.validateConfig();

        // 创建文本分割器
        this.textSplitter = new RecursiveTextSplitter(
            this.knowledgeRagConfig.chunkSize,
            this.knowledgeRagConfig.chunkOverlap
        );
    }

    /**
     * 验证配置参数
     */
    private validateConfig(): void {
        if (this.knowledgeRagConfig.topK <= 0) {
            throw new InvalidKnowledgeError('topK must be greater than 0');
        }
        if (this.knowledgeRagConfig.confidenceThreshold < 0 ||
            this.knowledgeRagConfig.confidenceThreshold > 1) {
            throw new InvalidKnowledgeError('confidenceThreshold must be between 0 and 1');
        }
        if (this.knowledgeRagConfig.chunkSize <= 0) {
            throw new InvalidKnowledgeError('chunkSize must be greater than 0');
        }
        if (this.knowledgeRagConfig.chunkOverlap < 0) {
            throw new InvalidKnowledgeError('chunkOverlap cannot be negative');
        }
    }

    /**
     * 初始化数据库连接和表
     */
    private async init(): Promise<void> {
        if (this.initialized) {
            return;
        }

        try {
            // 连接 LanceDB
            this.db = await connect(this.knowledgeRagConfig.dbPath);

            // 获取现有表列表
            const tableNames = await this.db.tableNames();

            // 创建或打开 knowledge_bases 表
            if (tableNames.includes(KNOWLEDGE_COLLECTION)) {
                this.knowledgeTable = await this.db.openTable(KNOWLEDGE_COLLECTION);
            } else {
                // 创建空表，schema 将在第一次插入时推断
                this.knowledgeTable = await this.db.createTable(KNOWLEDGE_COLLECTION, []);
            }

            // 创建或打开 knowledge_slices 表
            if (tableNames.includes(SLICE_COLLECTION)) {
                this.sliceTable = await this.db.openTable(SLICE_COLLECTION);
            } else {
                this.sliceTable = await this.db.createTable(SLICE_COLLECTION, []);
            }

            this.initialized = true;
        } catch (error) {
            throw new DatabaseError(`Failed to initialize database: ${error}`);
        }
    }

    /**
     * 验证知识库数据
     */
    private validateKnowledge(knowledge: IKnowledgeMate): void {
        if (!knowledge.name || knowledge.name.trim() === '') {
            throw new InvalidKnowledgeError('Name is required');
        }
        if (!knowledge.documentUrl || knowledge.documentUrl.trim() === '') {
            throw new InvalidKnowledgeError('Document URL is required');
        }
    }

    /**
     * 验证向量化服务是否可用
     */
    private validateEmbedding(): void {
        if (!this.textEmbedding) {
            throw new EmbeddingError('Text embedding service is not available');
        }
    }

    /**
     * 将数据库记录转换为 IKnowledgeMate
     */
    private parseKnowledgeRecord(record: any): IKnowledgeMate {
        return {
            id: String(record.id || ''),
            name: String(record.name || ''),
            description: String(record.description || ''),
            tags: JSON.parse(String(record.tags || '[]')),
            createdAt: Number(record.createdAt || 0),
            updatedAt: Number(record.updatedAt || 0),
            documentUrl: String(record.documentUrl || '')
        };
    }

    /**
     * 将数据库记录转换为 IKnowledgeMateSlice
     */
    private parseSliceRecord(record: any, distance: number): IKnowledgeMateSlice {
        const confidence = Math.max(0, Math.min(1, 1 - distance));

        return {
            id: String(record.id || ''),
            knowledgeId: String(record.knowledgeId || ''),
            content: String(record.content || ''),
            createdAt: Number(record.createdAt || 0),
            updatedAt: Number(record.updatedAt || 0),
            tags: JSON.parse(String(record.tags || '[]')),
            confidence: confidence
        };
    }

    // 方法实现占位
    async addKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        throw new Error('Method not implemented.');
    }
    async listKnowledge(): Promise<IKnowledgeMate[]> {
        throw new Error('Method not implemented.');
    }
    async deleteKnowledge(knowledgeId: string): Promise<void> {
        throw new Error('Method not implemented.');
    }
    async updateKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        throw new Error('Method not implemented.');
    }
    async getKnowledge(knowledgeId: string): Promise<IKnowledgeMate> {
        throw new Error('Method not implemented.');
    }
    async queryKnowledges(query: string): Promise<IKnowledgeMateSlice[]> {
        throw new Error('Method not implemented.');
    }
}
