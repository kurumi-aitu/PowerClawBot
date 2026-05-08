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
    getAgent(agentName : string): Promise<IAgent | undefined>;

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

    /**
     * 获取所有智能体组
     */
    getGroups(): AgentGroup[];

    /**
     * 创建智能体组
     * @param name 组名称
     * @param describe 组描述
     * @param entryAgent 入口智能体名称
     */
    createGroup(name: string, describe?: string, entryAgent?: string): Promise<AgentGroup>;

    /**
     * 删除智能体组
     * @param name 组名称
     */
    deleteGroup(name: string): Promise<void>;

    /**
     * 修改组名称
     * @param oldName 原组名称
     * @param newName 新组名称
     */
    renameGroup(oldName: string, newName: string): Promise<AgentGroup>;

    /**
     * 更新智能体组信息
     * @param name 组名称
     * @param updates 更新的字段
     */
    updateGroup(name: string, updates: Partial<Pick<AgentGroup, 'name' | 'describe' | 'entryAgent'>>): Promise<AgentGroup>;

    /**
     * 添加成员到组
     * @param groupName 组名称
     * @param agentName 智能体名称
     */
    addMemberToGroup(groupName: string, agentName: string): Promise<AgentGroup>;

    /**
     * 从组中移除成员
     * @param groupName 组名称
     * @param agentName 智能体名称
     */
    removeMemberFromGroup(groupName: string, agentName: string): Promise<AgentGroup>;

    /**
     * 获取指定组的所有成员
     * @param groupName 组名称
     */
    getGroupMembers(groupName: string): Promise<string[]>;

    /**
     * 从目录添加智能体
     * @param dir 智能体目录
     */
    addByDir(dir: string): Promise<void>;

}

