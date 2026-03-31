
/**
 * 文本嵌入接口
 */
export interface ITextEmbedding {
    /**
     * 文本嵌入
     */
    embed(text : string) : Promise<number[]>;

    /**
     * 文本嵌入多个文本
     */
    embeds(texts : string[]) : Promise<number[][]>;
}

