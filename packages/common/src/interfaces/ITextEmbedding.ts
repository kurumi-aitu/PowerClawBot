
/**
 * 文本嵌入接口
 */
export interface ITextEmbedding {
    /**
     * 文本嵌入
     */
    embed(text : string) : Promise<number[]>;
}

