
/**
 * 额外的智能体数据
 */
export interface ExtraAgentData {
    agent: string;
    agentType: 'agent' | 'group';
    /** 描述信息（可选，用于 @ 面板展示） */
    describe?: string;
}