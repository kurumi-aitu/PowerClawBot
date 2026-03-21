import { IAgent } from "./IAgent";


export interface IAgentManager {
    /**
     * 已加载的智能体
     */
    agents: IAgent[];
    
    /**
     * 加载智能体到内存
     */
    loadAgentsToMemory(): Promise<void>;

    /**
     * 加载智能体
     */
    getAgent(agentName : string): Promise<IAgent>;
}

