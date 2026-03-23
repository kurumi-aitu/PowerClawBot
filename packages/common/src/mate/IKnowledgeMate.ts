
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


