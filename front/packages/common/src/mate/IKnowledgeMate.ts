
/**
 * 知识库接口
 */
export interface IKnowledgeMate {
    /**
     * 知识库ID
     */
    id : string;

    /**
     * 知识库名称
     */
    name : string;

    /**
     * 知识库描述
     */
    description : string;

    /**
     * 知识库标签
     */
    tags : string[];

    /**
     * 知识库创建时间
     */
    createdAt : number;

     /**
      * 知识库更新时间
      */
    updatedAt : number;

    /**
     * 知识库文档URL
     */
    documentUrl : string;

    /**
     * 文档类型区分符
     * - 'url': documentUrl 是一个网页 URL
     * - 'file': documentUrl 是本地文件路径
     * - 'text': documentUrl 存储内联 Markdown 内容
     */
    documentType: 'url' | 'file' | 'text';

    /**
     * 文件下载 URL 数组（仅当 documentType 为 'file' 时有值）
     */
    fileDownloadUrls?: string[];
}

/**
 * 知识库元数据切片接口
 */
export interface IKnowledgeMateSlice {
    
    /**
     * 知识库元数据切片ID
     */
    id : string;

    /**
     * 知识库ID
     */
    knowledgeId : string;

    /**
     * 知识库元数据切片内容
     */
    content : string;

    /**
     * 知识库元数据切片创建时间
     */
    createdAt : number;

    /**
     * 知识库元数据切片更新时间
     */
    updatedAt : number;

    /**
     * 知识库元数据切片标签
     */
    tags : string[];

    /**
     * 置信度
     */
    confidence : number;
}


