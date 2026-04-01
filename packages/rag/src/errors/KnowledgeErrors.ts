/**
 * 知识库操作基础错误类
 */
export class KnowledgeError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'KnowledgeError';
        Object.setPrototypeOf(this, KnowledgeError.prototype);
    }
}

/**
 * 知识库不存在错误
 */
export class KnowledgeNotFoundError extends KnowledgeError {
    constructor(knowledgeId: string) {
        super(`Knowledge not found: ${knowledgeId}`);
        this.name = 'KnowledgeNotFoundError';
        Object.setPrototypeOf(this, KnowledgeNotFoundError.prototype);
    }
}

/**
 * 知识库数据无效错误
 */
export class InvalidKnowledgeError extends KnowledgeError {
    constructor(message: string) {
        super(`Invalid knowledge: ${message}`);
        this.name = 'InvalidKnowledgeError';
        Object.setPrototypeOf(this, InvalidKnowledgeError.prototype);
    }
}

/**
 * 向量化服务错误
 */
export class EmbeddingError extends KnowledgeError {
    constructor(message: string) {
        super(`Embedding error: ${message}`);
        this.name = 'EmbeddingError';
        Object.setPrototypeOf(this, EmbeddingError.prototype);
    }
}

/**
 * 数据库操作错误
 */
export class DatabaseError extends KnowledgeError {
    constructor(message: string) {
        super(`Database error: ${message}`);
        this.name = 'DatabaseError';
        Object.setPrototypeOf(this, DatabaseError.prototype);
    }
}
