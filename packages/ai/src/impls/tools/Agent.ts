import { IAgent, ISkill, ISkillManager, ITools, IToolsManager } from "@xyxandwxx/common";
import * as fs from 'fs/promises';
import * as path from 'path';

/**
 * 代理
 * @param name 代理名称
 * @param describe 代理描述
 * @param systemPrompt 系统提示
 * @param tools 工具
 * @param skills 技能
 */
export class Agent implements IAgent {

    /**
     * 代理图标
     */
    public icon?: string;
    /**
     * 代理名称
     */
    public name: string = '';
    
    /**
     * 描述
     */
    public describe: string = '';

    /**
     * 系统提示
     */
    public systemPrompt: string = '';

    /**
     * 工具
     */
    public tools?: ITools[];

    /**
     * 技能
     */
    public skills?: ISkill[];

    /**
     * 代理模型
     */
    public models?: string[];

    /**
     * 代理温度
     */
    public temperature?: number;

    /**
     * 代理目录
     */
    public baseDir: string;


    constructor(agentDir : string) {
        this.baseDir = agentDir;
    }

    /**
     * 加载代理
     * @param agentDir 代理目录
     * @param skillManager 技能管理器
     * @param toolsManager 工具管理器
     */
    static async loadAgent(agentDir : string, skillManager : ISkillManager, toolsManager : IToolsManager) : Promise<Agent> {
        const agent = new Agent(agentDir);
        
        // 读取 agent.json 配置文件
        const agentJsonPath = path.join(agentDir, 'agent.json');
        const agentJsonContent = await fs.readFile(agentJsonPath, 'utf8');
        const agentConfig = JSON.parse(agentJsonContent);
        
        // 设置代理名称为目录名
        agent.name = path.basename(agentDir);
        // 设置代理描述
        agent.describe = agentConfig.describe || '';

        // 读取 role.md 文件作为系统提示
        const roleMdPath = path.join(agentDir, 'role.md');
        const roleContent = await fs.readFile(roleMdPath, 'utf8');
        agent.systemPrompt = roleContent;

        // 加载图标
        if(agentConfig.icon) {
            
        }

        // 加载模型配置
        if (agentConfig.models && Array.isArray(agentConfig.models)) {
            agent.models = agentConfig.models;
        }

        // 加载温度配置
        if (agentConfig.temperature !== undefined && typeof agentConfig.temperature === 'number') {
            agent.temperature = agentConfig.temperature;
        }
        
        // 加载工具
        if (agentConfig.tools && Array.isArray(agentConfig.tools)) {
            for (const toolName of agentConfig.tools) {
                const tool = await toolsManager.getTool(toolName);
                if (tool) {
                    if(!agent.tools) {
                        agent.tools = [];
                    }
                    agent.tools.push(tool);
                }
            }
        }
        
        // 加载技能
        if (agentConfig.skills && Array.isArray(agentConfig.skills)) {
            for (const skillName of agentConfig.skills) {
                const skill = await skillManager.getSkill(skillName);
                if (skill) {
                    if(!agent.skills) {
                        agent.skills = [];
                    }
                    agent.skills.push(skill);
                }
            }
        }

        return agent;
    }
}

