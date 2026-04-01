/**
 * 递归文本分割器
 * 使用多级分隔符递归切割文本，为相邻块添加重叠以保持上下文连续性
 */
export class RecursiveTextSplitter {
    private readonly chunkSize: number;
    private readonly chunkOverlap: number;
    private readonly separators: string[];

    /**
     * 构造递归文本分割器
     * @param chunkSize 每个块的目标大小（字符数）
     * @param chunkOverlap 相邻块之间的重叠字符数
     * @param separators 分隔符优先级列表（从高到低）
     */
    constructor(
        chunkSize: number,
        chunkOverlap: number,
        separators: string[] = ["\n\n", "\n", "。", ".", "!", "?", ";", " ", ""]
    ) {
        if (chunkSize <= 0) {
            throw new Error('chunkSize must be greater than 0');
        }
        if (chunkOverlap < 0) {
            throw new Error('chunkOverlap cannot be negative');
        }
        if (chunkOverlap >= chunkSize) {
            throw new Error('chunkOverlap must be less than chunkSize');
        }

        this.chunkSize = chunkSize;
        this.chunkOverlap = chunkOverlap;
        this.separators = separators;
    }

    /**
     * 分割文本为多个块
     * @param text 要分割的文本
     * @returns 分割后的文本块数组
     */
    splitText(text: string): string[] {
        if (!text || text.length === 0) {
            return [];
        }

        if (text.length <= this.chunkSize) {
            return [text];
        }

        // 递归分割
        const splits = this.recursiveSplit(text, this.separators);

        // 合并小块并添加重叠
        return this.mergeSplits(splits);
    }

    /**
     * 递归分割逻辑
     * @param text 要分割的文本
     * @param separators 可用的分隔符列表
     * @returns 分割后的文本片段
     */
    private recursiveSplit(text: string, separators: string[]): string[] {
        // 如果文本足够小，直接返回
        if (text.length <= this.chunkSize) {
            return [text];
        }

        // 如果没有更多分隔符，按字符硬切
        if (separators.length === 0) {
            const result: string[] = [];
            for (let i = 0; i < text.length; i += this.chunkSize) {
                result.push(text.slice(i, i + this.chunkSize));
            }
            return result;
        }

        // 尝试当前分隔符
        const separator = separators[0];
        const remainingSeparators = separators.slice(1);

        // 如果分隔符为空字符串，按字符切割
        if (separator === '') {
            return this.recursiveSplit(text, []);
        }

        // 使用当前分隔符切割
        const parts = text.split(separator);

        // 如果切割失败（只有一个部分），尝试下一个分隔符
        if (parts.length === 1) {
            return this.recursiveSplit(text, remainingSeparators);
        }

        // 合并部分，确保不超过 chunkSize
        const result: string[] = [];
        let currentChunk = '';

        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            const partWithSep = i < parts.length - 1 ? part + separator : part;

            // 如果单个部分就超过了 chunkSize，需要递归切割
            if (partWithSep.length > this.chunkSize) {
                // 先保存当前累积的块
                if (currentChunk.length > 0) {
                    result.push(currentChunk);
                    currentChunk = '';
                }
                // 递归切割这个大部分
                const subSplits = this.recursiveSplit(partWithSep, remainingSeparators);
                result.push(...subSplits);
                continue;
            }

            // 检查添加这部分是否会超过 chunkSize
            if (currentChunk.length + partWithSep.length > this.chunkSize) {
                // 保存当前块，开始新块
                if (currentChunk.length > 0) {
                    result.push(currentChunk);
                }
                currentChunk = partWithSep;
            } else {
                // 添加到当前块
                currentChunk += partWithSep;
            }
        }

        // 保存最后一个块
        if (currentChunk.length > 0) {
            result.push(currentChunk);
        }

        return result;
    }

    /**
     * 合并小块并添加重叠
     * @param splits 初始分割结果
     * @returns 添加重叠后的文本块
     */
    private mergeSplits(splits: string[]): string[] {
        if (splits.length === 0) {
            return [];
        }

        if (this.chunkOverlap === 0) {
            return splits;
        }

        const result: string[] = [];

        for (let i = 0; i < splits.length; i++) {
            let chunk = splits[i];

            // 如果不是第一个块，添加前一个块的尾部作为重叠
            if (i > 0 && this.chunkOverlap > 0) {
                const prevChunk = splits[i - 1];
                const overlapStart = Math.max(0, prevChunk.length - this.chunkOverlap);
                const overlap = prevChunk.slice(overlapStart);
                chunk = overlap + chunk;
            }

            result.push(chunk);
        }

        return result;
    }
}
