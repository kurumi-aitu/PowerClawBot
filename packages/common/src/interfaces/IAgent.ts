import { describe } from 'node:test';
import { ITools } from './ITools';
import { ISkill } from './ISkill';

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
     * 代理工具
     */
    tools? : ITools[];

    /**
     * 代理技能
     */
    skills? : ISkill[];
    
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
}
