import { IKnowledgeMate, IKnowledgeMateSlice } from "@/mate/IKnowledgeMate.js";

// 支持导入的文件扩展名
export const supportedImportFileExtensions = ['pdf', 'docx', 'doc', 'xls', 'xlsx', 'txt', 'md', 'markdown'] as const;

/**
 * 知识库接口
 */
export interface IKnowledgeManager {

    /**
     * 添加知识库
     */
    addKnowledge(knowledge : IKnowledgeMate) : Promise<IKnowledgeMate>;

    /**
     * 列出知识库
     */
    listKnowledge() : Promise<IKnowledgeMate[]>;

    
    /**
     * 删除知识库
     */
    deleteKnowledge(knowledgeId : string) : Promise<void>;

    /**
     * 更新知识库
     */
    updateKnowledge(knowledge : IKnowledgeMate) : Promise<IKnowledgeMate>;

    /**
     * 获取知识库
     */
    getKnowledge(knowledgeId : string) : Promise<IKnowledgeMate>;

    /**
     * 获取知识库列表
     */
    getKnowledges(knowledgeIds : string[]) : Promise<IKnowledgeMate[]>;

    /**
     * 查询知识库
     * @param query 查询字符串
     * @param knowledgeIds 可选，指定只查询某些知识库下的切片
     * @returns 查询结果 知识库切片
     */
    queryKnowledges(query : string, knowledgeIds? : string[]) : Promise<IKnowledgeMateSlice[]>;
    
}

