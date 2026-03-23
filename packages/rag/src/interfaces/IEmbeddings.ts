/**
 * 嵌入模型接口
 */
export interface IEmbeddings {
    /**
     * 为文本生成嵌入向量
     */
    embedQuery(query: string): Promise<number[]>;

    /**
     * 为文档列表生成嵌入向量
     */
    embedDocuments(documents: string[]): Promise<number[][]>;
}
