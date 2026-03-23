import { describe } from 'node:test';
import { ITools } from './ITools';
import { ISkill } from './ISkill';

export interface IAgent {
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
    tools : ITools[];

    /**
     * 代理技能
     */
    skills : ISkill[];

    /**
     * 代理聊天
     * @param message 消息
     */
    chat(message: string): Promise<string>;
}
