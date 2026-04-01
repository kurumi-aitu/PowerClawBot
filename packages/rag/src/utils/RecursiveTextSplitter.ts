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
     * 递归分割逻辑（待实现）
     */
    private recursiveSplit(text: string, separators: string[]): string[] {
        // 占位实现
        return [text];
    }

    /**
     * 合并小块并添加重叠（待实现）
     */
    private mergeSplits(splits: string[]): string[] {
        // 占位实现
        return splits;
    }
}
