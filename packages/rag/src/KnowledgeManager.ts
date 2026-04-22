import {
    IKnowledgeManager,
    IKnowledgeMate,
    IKnowledgeMateSlice,
    ITextEmbedding,
    textEmbeddingId,
    KnowledgeRagConfig,
    IPowerClawConfig,
    powerClawConfigId,
    supportedImportFileExtensions
} from "@xyxandwxx/common";
import { autoWired, paramInject } from '@xyxandwxx/autofac';
import { v4 as uuidv4 } from "uuid";
import { connect, Connection, Table } from "@lancedb/lancedb";
import { RecursiveTextSplitter } from "./utils/RecursiveTextSplitter.js";
import { computeHash } from "./utils/hash.js";
import {
    KnowledgeNotFoundError,
    InvalidKnowledgeError,
    EmbeddingError,
    DatabaseError
} from "./errors/KnowledgeErrors.js";
import path from 'path';
import {
    extractContentFromFile,
    extractContentFromUrl,
    isSupportedFileType,
    detectFileType
} from "./utils/fileContentExtractor.js";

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
     * 初始化 Promise,用于防止并发初始化
     */
    private initPromise: Promise<void> | null = null;

    /**
     * 知识库管理器
     * @param config PowerClaw 配置信息
     */
    constructor(@paramInject(powerClawConfigId) private config: IPowerClawConfig) {
        this.knowledgeRagConfig = this.config.knowledgeRagConfig;

        // 验证配置
        this.validateConfig();

        // 创建文本分割器
        this.textSplitter = new RecursiveTextSplitter(
            this.knowledgeRagConfig.chunkSize ?? 1000,
            this.knowledgeRagConfig.chunkOverlap ?? 200
        );
    }

    /**
     * 验证配置参数
     */
    private validateConfig(): void {
        if ((this.knowledgeRagConfig.topK ?? 0) <= 0) {
            throw new InvalidKnowledgeError('topK must be greater than 0');
        }
        if ((this.knowledgeRagConfig.confidenceThreshold ?? 0) < 0 ||
            (this.knowledgeRagConfig.confidenceThreshold ?? 1) > 1) {
            throw new InvalidKnowledgeError('confidenceThreshold must be between 0 and 1');
        }
        if ((this.knowledgeRagConfig.chunkSize ?? 0) <= 0) {
            throw new InvalidKnowledgeError('chunkSize must be greater than 0');
        }
        if ((this.knowledgeRagConfig.chunkOverlap ?? 0) < 0) {
            throw new InvalidKnowledgeError('chunkOverlap cannot be negative');
        }
    }

    /**
     * 初始化数据库连接和表
     */
    public async init(): Promise<void> {
        // 如果已经初始化,直接返回
        if (this.initialized) {
            return;
        }

        // 如果正在初始化,等待初始化完成
        if (this.initPromise) {
            return this.initPromise;
        }

        // 创建初始化 Promise
        this.initPromise = this.doInit();
        try {
            await this.initPromise;
        } finally {
            this.initPromise = null;
        }
    }

    /**
     * 执行实际的初始化操作
     */
    private async doInit(): Promise<void> {
        try {
            // 连接 LanceDB
            this.db = await connect(path.join(this.config.rootDir, 'knowledge', 'db'));

            // 获取现有表列表
            const tableNames = await this.db.tableNames();

            // 创建或打开 knowledge_bases 表
            if (tableNames.includes(KNOWLEDGE_COLLECTION)) {
                try {
                    this.knowledgeTable = await this.db.openTable(KNOWLEDGE_COLLECTION);
                    // 检查 schema 是否需要迁移
                    const hasDocumentType = await this.checkTableSchema(this.knowledgeTable, ['documentType']);
                    if (!hasDocumentType) {
                        await this.migrateKnowledgeTableSchema();
                    }
                } catch (error) {
                    // 表损坏，删除并重新创建
                    try {
                        await this.db.dropTable(KNOWLEDGE_COLLECTION);
                    } catch (dropError) {
                        // 忽略删除失败
                    }
                    // 重新创建表
                    const initialKnowledge = {
                        id: '__init__',
                        name: '__init__',
                        description: '__init__',
                        tags: '[]',
                        createdAt: 0,
                        updatedAt: 0,
                        documentUrl: '__init__',
                        documentType: 'text',
                        contentHash: '__init__'
                    };
                    this.knowledgeTable = await this.db.createTable(KNOWLEDGE_COLLECTION, [initialKnowledge]);
                    await this.knowledgeTable.delete(`id = '__init__'`);
                }
            } else {
                // 创建表时提供初始记录以建立 schema
                const initialKnowledge = {
                    id: '__init__',
                    name: '__init__',
                    description: '__init__',
                    tags: '[]',
                    createdAt: 0,
                    updatedAt: 0,
                    documentUrl: '__init__',
                    documentType: 'text',
                    contentHash: '__init__'
                };
                this.knowledgeTable = await this.db.createTable(KNOWLEDGE_COLLECTION, [initialKnowledge]);
                // 删除初始化记录
                await this.knowledgeTable.delete(`id = '__init__'`);
            }

            // 创建或打开 knowledge_slices 表
            if (tableNames.includes(SLICE_COLLECTION)) {
                try {
                    this.sliceTable = await this.db.openTable(SLICE_COLLECTION);
                } catch (error) {
                    // 表损坏，删除并重新创建
                    try {
                        await this.db.dropTable(SLICE_COLLECTION);
                    } catch (dropError) {
                        // 忽略删除失败
                    }
                    // 重新创建表
                    const initialSlice = {
                        id: '__init__',
                        knowledgeId: '__init__',
                        content: '__init__',
                        contentHash: '__init__',
                        vector: Array(768).fill(0),
                        tags: '[]',
                        createdAt: 0,
                        updatedAt: 0
                    };
                    this.sliceTable = await this.db.createTable(SLICE_COLLECTION, [initialSlice]);
                    await this.sliceTable.delete(`id = '__init__'`);
                }
            } else {
                // 创建表时提供初始记录以建立 schema (包含向量字段)
                const initialSlice = {
                    id: '__init__',
                    knowledgeId: '__init__',
                    content: '__init__',
                    contentHash: '__init__',
                    vector: Array(768).fill(0), // 768维零向量,与实际嵌入模型输出维度匹配
                    tags: '[]',
                    createdAt: 0,
                    updatedAt: 0
                };
                this.sliceTable = await this.db.createTable(SLICE_COLLECTION, [initialSlice]);
                // 删除初始化记录
                await this.sliceTable.delete(`id = '__init__'`);
            }

            this.initialized = true;
        } catch (error) {
            throw new DatabaseError(`Failed to initialize database: ${error}`);
        }
    }

    /**
     * 检查表的 schema 是否包含所需字段
     */
    private async checkTableSchema(table: Table, requiredFields: string[]): Promise<boolean> {
        try {
            const schema = await table.schema();
            const fieldNames = (schema.names || []) as string[];
            return requiredFields.every(field => fieldNames.includes(field));
        } catch (error) {
            return false;
        }
    }

    /**
     * 迁移 knowledge_bases 表 schema，兼容旧数据
     */
    private async migrateKnowledgeTableSchema(): Promise<void> {
        // 读取现有数据
        let existingData: any[] = [];
        try {
            existingData = await (this.knowledgeTable! as any)
                .query()
                .limit(10000)
                .toArray();
        } catch (error) {
            existingData = [];
        }

        // 删除旧表
        try {
            await this.db!.dropTable(KNOWLEDGE_COLLECTION);
        } catch (dropError) {
            // 忽略删除失败
        }

        // 创建新表
        const initialKnowledge = {
            id: '__init__',
            name: '__init__',
            description: '__init__',
            tags: '[]',
            createdAt: 0,
            updatedAt: 0,
            documentUrl: '__init__',
            documentType: 'text',
            contentHash: '__init__'
        };
        this.knowledgeTable = await this.db!.createTable(KNOWLEDGE_COLLECTION, [initialKnowledge]);
        await this.knowledgeTable.delete(`id = '__init__'`);

        // 迁移旧数据（旧数据默认 documentType 为 text）
        if (existingData.length > 0) {
            const migratedData = existingData
                .filter(record => record.id !== '__init__')
                .map(record => ({
                    id: String(record.id || ''),
                    name: String(record.name || ''),
                    description: String(record.description || ''),
                    tags: String(record.tags || '[]'),
                    createdAt: Number(record.createdAt || 0),
                    updatedAt: Number(record.updatedAt || 0),
                    documentUrl: String(record.documentUrl || ''),
                    documentType: 'text',
                    contentHash: String(record.contentHash || '')
                }));
            if (migratedData.length > 0) {
                await this.knowledgeTable.add(migratedData);
            }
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
        if (!knowledge.documentType || !['url', 'file', 'text'].includes(knowledge.documentType)) {
            throw new InvalidKnowledgeError('documentType must be url, file, or text');
        }
    }

    /**
     * 根据 documentType 获取文档内容
     * 支持多种文件格式: pdf, docx, doc, xls, xlsx, txt, md
     */
    private async getDocumentContent(knowledge: IKnowledgeMate): Promise<string> {
        switch (knowledge.documentType) {
            case 'text':
                return knowledge.documentUrl;
            case 'file':
                try {
                    const uploadDir = this.knowledgeRagConfig.uploadDir;
                    let filePaths: string[] = [];

                    // 尝试解析 JSON 格式的文件元数据
                    try {
                        const metadata = JSON.parse(knowledge.documentUrl);
                        if (Array.isArray(metadata)) {
                            // 多文件情况 - 收集所有文件的实际路径
                            for (const file of metadata) {
                                const filePath = path.isAbsolute(file.path)
                                    ? file.path
                                    : path.join(uploadDir || '', file.path);
                                filePaths.push(filePath);
                            }
                        } else {
                            // 单文件情况（新格式）
                            const filePath = path.isAbsolute(metadata.path)
                                ? metadata.path
                                : path.join(uploadDir || '', metadata.path);
                            filePaths.push(filePath);
                        }
                    } catch {
                        // 单文件情况（旧格式）- documentUrl 直接是路径
                        const filePath = path.isAbsolute(knowledge.documentUrl)
                            ? knowledge.documentUrl
                            : path.join(uploadDir || '', knowledge.documentUrl);
                        filePaths.push(filePath);
                    }

                    // 提取所有文件内容并合并
                    const contents: string[] = [];
                    for (const filePath of filePaths) {
                        const fileType = detectFileType(filePath);

                        // 如果是不支持的文件类型，给出警告但尝试作为文本读取
                        if (fileType === 'unknown') {
                            console.warn(
                                `Warning: Unsupported file type for ${filePath}. ` +
                                `Supported types: ${supportedImportFileExtensions.join(', ')}. ` +
                                `Attempting to read as plain text.`
                            );
                        }

                        const content = await extractContentFromFile(filePath);
                        if (content && content.trim()) {
                            contents.push(content);
                        }
                    }

                    return contents.join('\n\n');
                } catch (error) {
                    throw new InvalidKnowledgeError(`Failed to read file: ${error}`);
                }
            case 'url':
                try {
                    return await extractContentFromUrl(knowledge.documentUrl);
                } catch (error) {
                    throw new InvalidKnowledgeError(`Failed to fetch URL: ${error}`);
                }
            default:
                throw new InvalidKnowledgeError('Invalid documentType');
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
            documentUrl: String(record.documentUrl || ''),
            documentType: (record.documentType as 'url' | 'file' | 'text') || 'text'
        };
    }

    /**
     * 将数据库记录转换为 IKnowledgeMateSlice
     */
    private parseSliceRecord(record: any, distance: number): IKnowledgeMateSlice {
        // L2 距离转换为置信度: 1 / (1 + distance)
        // 这样距离为0时置信度为1,距离越大置信度越接近0
        const confidence = 1 / (1 + distance);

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

    async listKnowledge(): Promise<IKnowledgeMate[]> {
        // 初始化数据库
        await this.init();

        try {
            const results = await (this.knowledgeTable! as any)
                .query()
                .limit(1000) // 限制返回数量
                .toArray();

            if (!results || results.length === 0) {
                return [];
            }

            // 转换并按 updatedAt 降序排序
            const knowledges = results.map((record: any) => this.parseKnowledgeRecord(record));
            knowledges.sort((a: IKnowledgeMate, b: IKnowledgeMate) => b.updatedAt - a.updatedAt);

            return knowledges;
        } catch (error) {
            throw new DatabaseError(`Failed to list knowledge: ${error}`);
        }
    }

    async addKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        // 初始化数据库
        await this.init();

        // 验证输入
        this.validateKnowledge(knowledge);
        this.validateEmbedding();

        // 生成 ID（如果需要）
        if (!knowledge.id || knowledge.id.trim() === '') {
            knowledge.id = uuidv4();
        }

        // 检查 ID 是否已存在
        try {
            const existing = await (this.knowledgeTable! as any)
                .query()
                .where(`id = '${knowledge.id}'`)
                .limit(1)
                .toArray();

            if (existing && existing.length > 0) {
                throw new InvalidKnowledgeError(`Knowledge with ID ${knowledge.id} already exists`);
            }
        } catch (error) {
            if (error instanceof InvalidKnowledgeError) {
                throw error;
            }
            // 表可能为空，忽略查询错误
        }

        // 获取文档内容
        const documentContent = await this.getDocumentContent(knowledge);
        if (!documentContent || documentContent.trim() === '') {
            throw new InvalidKnowledgeError('Document content is empty');
        }

        // 计算文档内容哈希
        const contentHash = computeHash(documentContent);

        // 切割文档
        const chunks = this.textSplitter.splitText(documentContent);
        if (chunks.length === 0) {
            throw new InvalidKnowledgeError('Document splitting resulted in no chunks');
        }

        // 生成向量
        let vectors: number[][];
        try {
            vectors = await this.textEmbedding!.embeds(chunks);
        } catch (error) {
            throw new EmbeddingError(`Failed to generate embeddings: ${error}`);
        }

        // 设置时间戳
        const now = Date.now();
        knowledge.createdAt = now;
        knowledge.updatedAt = now;

        // 插入知识库记录
        const knowledgeRecord = {
            id: knowledge.id,
            name: knowledge.name,
            description: knowledge.description,
            tags: JSON.stringify(knowledge.tags),
            createdAt: knowledge.createdAt,
            updatedAt: knowledge.updatedAt,
            documentUrl: knowledge.documentUrl,
            documentType: knowledge.documentType,
            contentHash: contentHash
        };

        try {
            await this.knowledgeTable!.add([knowledgeRecord]);
        } catch (error) {
            throw new DatabaseError(`Failed to insert knowledge: ${error}`);
        }

        // 插入切片记录
        const sliceRecords = chunks.map((chunk, index) => ({
            id: uuidv4(),
            knowledgeId: knowledge.id,
            content: chunk,
            contentHash: computeHash(chunk),
            vector: vectors[index],
            tags: JSON.stringify(knowledge.tags),
            createdAt: now,
            updatedAt: now
        }));

        try {
            await this.sliceTable!.add(sliceRecords);
        } catch (error) {
            // 回滚：删除已插入的知识库记录
            try {
                await this.knowledgeTable!.delete(`id = '${knowledge.id}'`);
            } catch (rollbackError) {
                // 记录但不抛出回滚错误
                console.error('Failed to rollback knowledge record:', rollbackError);
            }
            throw new DatabaseError(`Failed to insert slices: ${error}`);
        }

        return knowledge;
    }
    async getKnowledge(knowledgeId: string): Promise<IKnowledgeMate> {
        // 初始化数据库
        await this.init();

        if (!knowledgeId || knowledgeId.trim() === '') {
            throw new InvalidKnowledgeError('Knowledge ID is required');
        }

        try {
            const results = await (this.knowledgeTable! as any)
                .query()
                .where(`id = '${knowledgeId}'`)
                .limit(1)
                .toArray();

            if (!results || results.length === 0) {
                throw new KnowledgeNotFoundError(knowledgeId);
            }

            return this.parseKnowledgeRecord(results[0]);
        } catch (error) {
            if (error instanceof KnowledgeNotFoundError) {
                throw error;
            }
            throw new DatabaseError(`Failed to get knowledge: ${error}`);
        }
    }

    /**
     * 获取知识库列表
     */
    async getKnowledges(knowledgeIds: string[]): Promise<IKnowledgeMate[]> {
        // 初始化数据库
        await this.init();

        // 如果 ID 列表为空，返回空数组
        if (!knowledgeIds || knowledgeIds.length === 0) {
            return [];
        }

        // 过滤掉空字符串
        const validIds = knowledgeIds.filter(id => id && id.trim() !== '');
        if (validIds.length === 0) {
            return [];
        }

        try {
            // 构建 IN 查询条件，转义单引号防止 SQL 注入
            const escapedIds = validIds.map(id => `'${id.replace(/'/g, "''")}'`).join(', ');
            const results = await (this.knowledgeTable! as any)
                .query()
                .where(`id IN (${escapedIds})`)
                .limit(validIds.length)
                .toArray();

            if (!results || results.length === 0) {
                return [];
            }

            // 转换为 IKnowledgeMate 对象
            return results.map((record: any) => this.parseKnowledgeRecord(record));
        } catch (error) {
            throw new DatabaseError(`Failed to get knowledges: ${error}`);
        }
    }

    async deleteKnowledge(knowledgeId: string): Promise<void> {
        // 初始化数据库
        await this.init();

        if (!knowledgeId || knowledgeId.trim() === '') {
            throw new InvalidKnowledgeError('Knowledge ID is required');
        }

        // 验证知识库是否存在
        try {
            await this.getKnowledge(knowledgeId);
        } catch (error) {
            if (error instanceof KnowledgeNotFoundError) {
                throw error;
            }
            throw new DatabaseError(`Failed to verify knowledge existence: ${error}`);
        }

        // 先删除切片
        try {
            await this.sliceTable!.delete(`\`knowledgeId\` = '${knowledgeId}'`);
        } catch (error) {
            throw new DatabaseError(`Failed to delete slices: ${error}`);
        }

        // 再删除知识库
        try {
            await this.knowledgeTable!.delete(`id = '${knowledgeId}'`);
        } catch (error) {
            throw new DatabaseError(`Failed to delete knowledge: ${error}`);
        }
    }
    async updateKnowledge(knowledge: IKnowledgeMate): Promise<IKnowledgeMate> {
        // 初始化数据库
        await this.init();

        // 验证输入
        this.validateKnowledge(knowledge);

        if (!knowledge.id || knowledge.id.trim() === '') {
            throw new InvalidKnowledgeError('Knowledge ID is required for update');
        }

        // 获取现有知识库记录
        let existingKnowledge: IKnowledgeMate;
        let existingRecord: any;
        try {
            const results = await (this.knowledgeTable! as any)
                .query()
                .where(`id = '${knowledge.id}'`)
                .limit(1)
                .toArray();

            if (!results || results.length === 0) {
                throw new KnowledgeNotFoundError(knowledge.id);
            }

            existingRecord = results[0];
            existingKnowledge = this.parseKnowledgeRecord(existingRecord);
        } catch (error) {
            if (error instanceof KnowledgeNotFoundError) {
                throw error;
            }
            throw new DatabaseError(`Failed to get existing knowledge: ${error}`);
        }

        // 获取新文档内容
        const newContent = await this.getDocumentContent(knowledge);
        if (!newContent || newContent.trim() === '') {
            throw new InvalidKnowledgeError('Document content is empty');
        }

        // 计算新内容哈希
        const newContentHash = computeHash(newContent);
        const oldContentHash = existingRecord.contentHash || '';

        // 更新时间戳
        knowledge.updatedAt = Date.now();
        knowledge.createdAt = existingKnowledge.createdAt; // 保留原创建时间

        // 如果内容未变，只更新元数据
        if (newContentHash === oldContentHash) {
            const updateRecord = {
                id: knowledge.id,
                name: knowledge.name,
                description: knowledge.description,
                tags: JSON.stringify(knowledge.tags),
                createdAt: knowledge.createdAt,
                updatedAt: knowledge.updatedAt,
                documentUrl: knowledge.documentUrl,
                documentType: knowledge.documentType,
                contentHash: oldContentHash
            };

            try {
                // LanceDB 不支持直接更新，需要删除后重新插入
                await this.knowledgeTable!.delete(`id = '${knowledge.id}'`);
                await this.knowledgeTable!.add([updateRecord]);
            } catch (error) {
                throw new DatabaseError(`Failed to update knowledge metadata: ${error}`);
            }

            return knowledge;
        }

        // 内容已变，执行智能差异更新
        this.validateEmbedding();

        // 切割新文档
        const newChunks = this.textSplitter.splitText(newContent);
        if (newChunks.length === 0) {
            throw new InvalidKnowledgeError('Document splitting resulted in no chunks');
        }

        // 计算新切片的哈希
        const newChunkHashes = new Map<string, string>();
        newChunks.forEach(chunk => {
            const hash = computeHash(chunk);
            newChunkHashes.set(hash, chunk);
        });

        // 获取现有切片
        let existingSlices: any[];
        try {
            existingSlices = await (this.sliceTable! as any)
                .query()
                .where(`\`knowledgeId\` = '${knowledge.id}'`)
                .limit(10000)
                .toArray();
        } catch (error) {
            existingSlices = [];
        }

        // 构建旧切片哈希集合
        const oldChunkHashes = new Set<string>();
        const oldSlicesByHash = new Map<string, any>();
        existingSlices.forEach(slice => {
            const hash = slice.contentHash || '';
            oldChunkHashes.add(hash);
            oldSlicesByHash.set(hash, slice);
        });

        // 计算差异
        const hashesToDelete: string[] = [];
        const hashesToAdd: string[] = [];

        // 找出要删除的（旧有但新无）
        oldChunkHashes.forEach(hash => {
            if (!newChunkHashes.has(hash)) {
                hashesToDelete.push(hash);
            }
        });

        // 找出要添加的（新有但旧无）
        newChunkHashes.forEach((chunk, hash) => {
            if (!oldChunkHashes.has(hash)) {
                hashesToAdd.push(hash);
            }
        });

        // 删除过时切片
        if (hashesToDelete.length > 0) {
            try {
                for (const hash of hashesToDelete) {
                    const slice = oldSlicesByHash.get(hash);
                    if (slice && slice.id) {
                        await this.sliceTable!.delete(`id = '${slice.id}'`);
                    }
                }
            } catch (error) {
                throw new DatabaseError(`Failed to delete old slices: ${error}`);
            }
        }

        // 添加新切片
        if (hashesToAdd.length > 0) {
            const chunksToAdd = hashesToAdd.map(hash => newChunkHashes.get(hash)!);

            // 生成向量
            let vectors: number[][];
            try {
                vectors = await this.textEmbedding!.embeds(chunksToAdd);
            } catch (error) {
                throw new EmbeddingError(`Failed to generate embeddings for new chunks: ${error}`);
            }

            // 插入新切片
            const now = Date.now();
            const newSliceRecords = chunksToAdd.map((chunk, index) => ({
                id: uuidv4(),
                knowledgeId: knowledge.id,
                content: chunk,
                contentHash: computeHash(chunk),
                vector: vectors[index],
                tags: JSON.stringify(knowledge.tags),
                createdAt: now,
                updatedAt: now
            }));

            try {
                await this.sliceTable!.add(newSliceRecords);
            } catch (error) {
                throw new DatabaseError(`Failed to insert new slices: ${error}`);
            }
        }

        // 更新知识库元数据
        const updateRecord = {
            id: knowledge.id,
            name: knowledge.name,
            description: knowledge.description,
            tags: JSON.stringify(knowledge.tags),
            createdAt: knowledge.createdAt,
            updatedAt: knowledge.updatedAt,
            documentUrl: knowledge.documentUrl,
            documentType: knowledge.documentType,
            contentHash: newContentHash
        };

        try {
            await this.knowledgeTable!.delete(`id = '${knowledge.id}'`);
            await this.knowledgeTable!.add([updateRecord]);
        } catch (error) {
            throw new DatabaseError(`Failed to update knowledge record: ${error}`);
        }

        return knowledge;
    }
    async queryKnowledges(query: string, knowledgeIds?: string[]): Promise<IKnowledgeMateSlice[]> {
        // 初始化数据库
        await this.init();

        // 验证输入和向量化服务
        if (!query || query.trim() === '') {
            return [];
        }
        this.validateEmbedding();

        // 生成查询向量
        let queryVector: number[];
        try {
            queryVector = await this.textEmbedding!.embed(query);
        } catch (error) {
            throw new EmbeddingError(`Failed to generate query embedding: ${error}`);
        }

        // 执行向量搜索
        try {
            let searchQuery = this.sliceTable!
                .vectorSearch(queryVector)
                .limit(this.knowledgeRagConfig.topK ?? 5);

            // 如果指定了 knowledgeIds，添加过滤条件
            if (knowledgeIds && knowledgeIds.length > 0) {
                const escapedIds = knowledgeIds.map(id => `'${id.replace(/'/g, "''")}'`).join(', ');
                searchQuery = (searchQuery as any).where(`\`knowledgeId\` IN (${escapedIds})`);
            }

            const results = await searchQuery.toArray();

            if (!results || results.length === 0) {
                return [];
            }

            // 转换结果并过滤低置信度
            const slices = results
                .map((record: any) => {
                    const distance = record._distance || 0;
                    return this.parseSliceRecord(record, distance);
                })
                .filter((slice: IKnowledgeMateSlice) => slice.confidence >= (this.knowledgeRagConfig.confidenceThreshold ?? 0.7));

            return slices;
        } catch (error) {
            throw new DatabaseError(`Failed to query knowledge: ${error}`);
        }
    }
}
