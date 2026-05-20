import { IAgent } from "./IAgent.js";

/**
 * 智能体组数据结构
 */
export interface AgentGroup {
    /**
     * 组名称
     */
    name: string;

    /**
     * 成员智能体名称列表
     */
    members: string[];

    /**
     * 入口智能体名称
     */
    entryAgent:string;

    /**
     * 小组能力介绍
     */
    describe?:string;
}

