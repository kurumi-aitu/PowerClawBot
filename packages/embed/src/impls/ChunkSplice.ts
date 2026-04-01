/**
 * 文档切割配置
 */
export interface ChunkSpliceConfig {
    /**
     * 每个块的最大字符数
     */
    chunkSize?: number;

    /**
     * 块之间的重叠字符数
     */
    chunkOverlap?: number;

    /**
     * 分隔符优先级列表（按优先级从高到低）
     */
    separators?: string[];
}

/**
 * 文档数据切割类
 * 将长文本切割成指定大小的多个片段，支持重叠和智能分割
 */
export class ChunkSplice {
    private chunkSize: number;
    private chunkOverlap: number;
    private separators: string[];

    /**
     * 默认分隔符（按优先级从高到低）
     */
    private static readonly DEFAULT_SEPARATORS = [
        '\n\n',  // 段落分隔
        '\n',    // 行分隔
        '。',    // 中文句号
        '！',    // 中文感叹号
        '？',    // 中文问号
        '.',     // 英文句号
        '!',     // 英文感叹号
        '?',     // 英文问号
        ';',     // 分号
        '；',    // 中文分号
        ',',     // 逗号
        '，',    // 中文逗号
        ' ',     // 空格
        ''       // 字符级别切割（最后的选择）
    ];

    constructor(config: ChunkSpliceConfig = {}) {
        this.chunkSize = config.chunkSize || 1000;
        this.chunkOverlap = config.chunkOverlap || 200;
        this.separators = config.separators || ChunkSplice.DEFAULT_SEPARATORS;

        // 验证配置
        if (this.chunkSize <= 0) {
            throw new Error('chunkSize must be greater than 0');
        }
        if (this.chunkOverlap < 0) {
            throw new Error('chunkOverlap must be non-negative');
        }
        if (this.chunkOverlap >= this.chunkSize) {
            throw new Error('chunkOverlap must be less than chunkSize');
        }
    }

    /**
     * 切割文本
     * @param text 要切割的文本
     * @returns 切割后的文本片段数组
     */
    split(text: string): string[] {
        if (!text || text.length === 0) {
            return [];
        }

        if (text.length <= this.chunkSize) {
            return [text];
        }

        return this.recursiveSplit(text, this.separators);
    }

    /**
     * 递归切割文本
     * @param text 要切割的文本
     * @param separators 当前可用的分隔符列表
     */
    private recursiveSplit(text: string, separators: string[]): string[] {
        const chunks: string[] = [];

        // 如果没有分隔符了，直接按大小切割
        if (separators.length === 0) {
            return this.splitBySize(text);
        }

        const separator = separators[0];
        const remainingSeparators = separators.slice(1);

        // 按当前分隔符切割
        const splits = separator ? text.split(separator) : [text];

        let currentChunk = '';
        for (let i = 0; i < splits.length; i++) {
            const piece = splits[i];
            const testChunk = currentChunk
                ? currentChunk + separator + piece
                : piece;

            // 如果加上这一段后不超过大小限制
            if (testChunk.length <= this.chunkSize) {
                currentChunk = testChunk;
            } else {
                // 保存当前块
                if (currentChunk) {
                    chunks.push(currentChunk);
                }

                // 如果单个 piece 超过大小限制，需要用更细粒度的分隔符切割
                if (piece.length > this.chunkSize) {
                    const subChunks = this.recursiveSplit(piece, remainingSeparators);
                    chunks.push(...subChunks);
                    currentChunk = '';
                } else {
                    currentChunk = piece;
                }
            }
        }

        // 添加最后一个块
        if (currentChunk) {
            chunks.push(currentChunk);
        }

        // 应用重叠
        return this.applyOverlap(chunks);
    }

    /**
     * 按大小强制切割文本（不考虑分隔符）
     */
    private splitBySize(text: string): string[] {
        const chunks: string[] = [];
        let start = 0;

        while (start < text.length) {
            const end = Math.min(start + this.chunkSize, text.length);
            chunks.push(text.substring(start, end));
            start = end - this.chunkOverlap;

            // 防止无限循环
            if (start >= end) {
                start = end;
            }
        }

        return chunks;
    }

    /**
     * 应用重叠策略
     * @param chunks 原始切割后的块
     * @returns 应用重叠后的块
     */
    private applyOverlap(chunks: string[]): string[] {
        if (chunks.length <= 1 || this.chunkOverlap === 0) {
            return chunks;
        }

        const overlappedChunks: string[] = [];

        for (let i = 0; i < chunks.length; i++) {
            let chunk = chunks[i];

            // 如果不是第一个块，添加前一个块的尾部作为重叠
            if (i > 0) {
                const prevChunk = chunks[i - 1];
                const overlapText = prevChunk.slice(-this.chunkOverlap);
                chunk = overlapText + chunk;
            }

            overlappedChunks.push(chunk);
        }

        return overlappedChunks;
    }

    /**
     * 批量切割多个文档
     * @param texts 要切割的文本数组
     * @returns 每个文本切割后的片段数组
     */
    splitBatch(texts: string[]): string[][] {
        return texts.map(text => this.split(text));
    }

    /**
     * 获取配置信息
     */
    getConfig(): ChunkSpliceConfig {
        return {
            chunkSize: this.chunkSize,
            chunkOverlap: this.chunkOverlap,
            separators: this.separators
        };
    }

    /**
     * 估算文本会被切割成多少个块
     * @param text 文本
     * @returns 预估的块数量
     */
    estimateChunkCount(text: string): number {
        if (!text || text.length === 0) {
            return 0;
        }

        if (text.length <= this.chunkSize) {
            return 1;
        }

        // 简单估算：总长度 / (块大小 - 重叠大小)
        const effectiveChunkSize = this.chunkSize - this.chunkOverlap;
        return Math.ceil(text.length / effectiveChunkSize);
    }
}
