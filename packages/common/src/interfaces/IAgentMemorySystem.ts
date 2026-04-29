import { IAgentBuildMessageContext } from "./IWorkflowPromptContext.js";
import { IAgent } from "./IAgent.js";
import { BaseMessage } from "@/messages/message.js";

/**
 * 记忆类型
 */
export enum MemoryType {
    /**
     * 个人记忆,用户的个人信息
     */
    personal = "personal",

    /**
     * 用户的工作相关的记忆
     */
    workMemory = "workmemory",

    /**
     * 其他记忆,用户其他信息
     */
    otherMemory = "othermemory",
}

/**
 * 长期记忆条目
 */
export interface LongTermMemory {
    /**
     * 唯一标识
     */
    id: string;

    /**
     * 记忆标题（一句话摘要，用于索引和检索）
     */
    title: string;

    /**
     * 记忆内容
     */
    content: string;

    /**
     * 关联的智能体名称
     */
    agentName?: string;

    /**
     * 创建时间戳
     */
    createdAt: number;

    /**
     * 更新时间戳
     */
    updatedAt: number;

    /**
     * 标签列表（用于分类和快速过滤）
     */
    tags?: string[];

    /**
     * 重要性评分（0-10，越高越重要）
     */
    importance?: number;

    /**
     * 被召回次数
     */
    recallCount?: number;

    /**
     * 最后一次被召回的时间戳
     */
    lastRecalledAt?: number;
}


/**
 * 上下文压缩结果
 */
export interface CompactResult {
    /**
     * 是否成功压缩
     */
    compacted: boolean;
    /**
     * 压缩前的 token 数
     */
    beforeTokens: number;
    /**
     * 压缩后的 token 数
     */
    afterTokens: number;
    /**
     * 使用的策略
     */
    strategy?: string;
    /**
     * 未压缩的原因（如果未压缩）
     */
    reason?: string;
    /**
     * 压缩生成的摘要内容（如果压缩成功）
     */
    summary?: string;
    /**
     * 被压缩的原始消息（如果压缩成功）
     */
    compactedMessages?: BaseMessage[];
}

/**
 * 智能体记忆系统接口
 * 提供单会话上下文压缩和跨会话长期记忆管理
 *
 * 实现说明：
 * - 默认实现 MemorySystem 通过文件系统存储长期记忆，支持纯文本匹配检索
 * - 可通过注入 ITextEmbedding 实现向量相似度检索增强
 * - 第三方组件（如 mem0）可通过实现此接口来替换默认实现
 */
export interface IAgentMemorySystem {

    // ---------------  这里接口主要考虑提供后续前端展示使用 -------------------
    /**
     * 获取用户的所有的长期记忆，条目，查询的时候可以不读取 content 字段，减少数据量
     */
    getUserMemorys(username: string): Promise<Array<LongTermMemory>>;

    /**
     * 获取长期记忆详情, 就是content 字段
     */
    getMemoryDetail(memoryId: string): Promise<string>;

    // ---------------  这里接口主要考虑提供后续前端展示使用 -------------------

    /**
     * 根据用户当前的输入消息，回忆相关的内容，提取相关记忆并且返回
     * 提取的会议片段数量，可以配置到 ChatSettings 配置中和从中读取
     *
     * 这函数其中还需要涉及记忆整理，如果触发了对话压缩条件，则进行记忆整理，该进入短期记忆的就进行短期记忆，改进入长期记忆的就进入长期记忆
     * @param context 可选的上下文，若传入且开启记忆精炼，则使用 LLM 对记忆进行筛选
     */
    rememory(userMessage: string, context?: IAgentBuildMessageContext): Promise<string | undefined>;

    /**
     * 归档上下文为记忆
     * @param context 智能体上下文
     */
    archiveMemory(context : IAgentBuildMessageContext): Promise<void>;

    /**
     * 自主触发的记忆机制
     * @param context 智能体上下文
     * @param memoryType 记忆类型
     * @param memory 记忆内容
     * @param tags 标签列表
     */
    saveToMemory(context : IAgentBuildMessageContext, memoryType: MemoryType, memory: string, tags: string[]): Promise<void>;
}
