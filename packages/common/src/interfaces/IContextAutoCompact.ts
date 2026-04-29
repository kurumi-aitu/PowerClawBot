import { IAgentBuildMessageContext } from "./IWorkflowPromptContext.js";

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
}

/**
 * 上下文自动压缩接口
 *
 * 用于配置当对话上下文超过 Token 阈值时，如何自动压缩历史消息
 * 以释放上下文窗口空间，参考 Claude Code 的上下文管理机制
 */
export interface IContextAutoCompact {

    /**
     * 自动压缩上下文
     * 内部会自行判断是否需要压缩，根据配置的阈值和模型最大上下文长度
     * @param context 智能体构建消息上下文
     * @returns 压缩结果，包含是否压缩及压缩前后的 token 数
     */
    autoCompact(context: IAgentBuildMessageContext): Promise<CompactResult>;

}
