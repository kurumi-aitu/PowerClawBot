import { IAgentManager } from "./IAgentManager";
import { ISkillManager } from "./ISkillManager";
import { ISkill } from "./ISkill";
import { ITools } from "./ITools";
import { IToolsManager } from "./IToolsManager";

export interface IAgent {

    /**
     * 代理是否启用 (如果 undefined 则默认启用)
     */
    isEnabled? : boolean;

    /**
     * 代理图标
     */
    icon? : string;
    
    /**
     * 代理名称
     */
    name : string;

    /**
     * 代理描述
     */
    describe : string;
    
    /**
     * 代理系统提示
     */
    systemPrompt : string;

    /**
     * 代理工具名称列表
     */
    tools? : string[];

    /**
     * 代理技能
     */
    skills? : string[];
    
    /**
     * 代理模型
     */
    models? : string[];

    /**
     * 代理子代理名称
     */
    subAgents? : string[];

    /**
     * 代理温度
     */
    temperature? : number;

    /**
     * 是否允许调用所有子智能体（默认 false）
     */
    allowAllAgents? : boolean;

    /**
     * 是否允许调用所有工具（默认 true）
     */
    allowAllTools? : boolean;

    /**
     * 是否允许调用所有技能（默认 true）
     */
    allowAllSkills? : boolean;

    /**
     * 获取子代理
     */
    getSubAgents(agentManager : IAgentManager) : Promise<IAgent[]>;

    /**
     * 获取工具
     */
    getTools(toolsManager : IToolsManager) : Promise<ITools[]>;

    /**
     * 获取技能
     */
    getSkills(skillManager : ISkillManager) : Promise<ISkill[]>;
}
