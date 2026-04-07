import { IAgent } from "./IAgent.js";
import { ITools } from "./ITools.js";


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

    /**
     * 创建智能体
     * @param agent 智能体实例
     */
    createAgent(agent : IAgent): Promise<IAgent>;

    /**
     * 删除智能体
     * @param agentName 智能体名称
     */
    deleteAgent(agentName : string): Promise<void>;
    
    /**
     * 更新智能体
     * @param agent 智能体实例
     */
    updateAgent(agent : IAgent): Promise<IAgent>;

    /**
     * 获取所有启用的智能体
     */
    getEnabledAgents(): IAgent[];

    /**
     * 禁用智能体
     * @param agentName 智能体名称
     */
    disableAgent(agentName: string): Promise<void>;

    /**
     * 启用智能体
     * @param agentName 智能体名称
     */
    enableAgent(agentName: string): Promise<void>;

    /**
     * 获取子代理
     * @param agent 智能体名称或实例
     */
    getSubAgents(agent : string | IAgent) : Promise<IAgent[]>;

}

