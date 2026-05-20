import { IAgentBuildMessageContext } from "./IWorkflowPromptContext.js";
import { IAgent } from "./IAgent.js";
import { BaseMessage } from "@/messages/message.js";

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

export interface UserPreference {
    islike: boolean;
    contents: string[];
    reason: string;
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

    /**
     * 回忆相关的内容，提取相关记忆并且返回
     * @param userMessage 用户当前的输入消息
     * @param context 可选的上下文，若传入且开启记忆精炼，则使用 LLM 对记忆进行筛选
     */
    rememory(userMessage: string, context?: IAgentBuildMessageContext): Promise<string | undefined>;

    /**
     * 归档上下文为记忆
     * @param context 智能体上下文
     */
    archiveMemory(context : IAgentBuildMessageContext): Promise<void>;

    /**
     * 保存长期记忆
     * @param name 记忆名称
     * @param describe 记忆描述
     * @param fact 记忆内容
     * @param context 可选的上下文，用于超过限制时的 LLM 整合
     */
    saveFactMemory(name: string, describe: string, fact: string, context?: IAgentBuildMessageContext): Promise<void>;

    /**
     * 保存用户偏好
     * @param username 用户名
     * @param preference 用户偏好
     * @param context 可选的上下文，用于超过限制时的 LLM 整合
     */
    saveUserPreference(username: string, preference: UserPreference, context?: IAgentBuildMessageContext): Promise<void>;

    /**
     * 获取用户偏好
     * @param username 用户名
     * @returns 用户偏好
     */
    getUserPreference(username: string): Promise<string | undefined>;
}
