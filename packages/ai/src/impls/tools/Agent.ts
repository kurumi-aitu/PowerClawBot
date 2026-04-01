import { IAgent, IAgentManager, ISkill, ISkillManager, ITools, IToolsManager } from "@xyxandwxx/common";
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
     * 是否启用
     */
    public isEnabled: boolean = true;

    /**
     * 工具
     */
    public tools?: string[];

    /**
     * 技能
     */
    public skills?: string[];

    /**
     * 代理模型
     */
    public models?: string[];

    /**
     * 代理子代理
     */
    public subAgents?: string[];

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


    public async getSubAgents(agentManager: IAgentManager): Promise<IAgent[]> {
        if(!this.subAgents) {
            return agentManager.getEnabledAgents();
        }    
        const ags : IAgent[] = []
        await Promise.all(this.subAgents.map(async (subAgentName) => {
            const subAgent = await agentManager.getAgent(subAgentName);
            if(subAgent) {
                ags.push(subAgent);
            }
        }))
        return ags;
    }

    public async getTools(toolsManager: IToolsManager): Promise<ITools[]> {
        if(!this.tools) {
            return toolsManager.getEnabledTools();
        }    
        const tools : ITools[] = []
        await Promise.all(this.tools.map(async (toolName) => {
            const tool = await toolsManager.getTool(toolName);
            if(tool) {
                tools.push(tool);
            }
        }))
        return tools;
    }
    public async getSkills(skillManager: ISkillManager): Promise<ISkill[]> {
        if(!this.skills) {
            return skillManager.getEnabledSkills();
        }    
        const skills : ISkill[] = []
        await Promise.all(this.skills.map(async (skillName) => {
            const skill = await skillManager.getSkill(skillName);
            if(skill) {
                skills.push(skill);
            }
        }))
        return skills;
    }

    /**
     * 加载代理
     * @param agentDir 代理目录
     * @param skillManager 技能管理器
     * @param toolsManager 工具管理器
     */
    static async loadAgent(agentDir : string) : Promise<Agent> {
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
            let iconPath: string;

            // 判断是相对路径还是绝对路径
            if (path.isAbsolute(agentConfig.icon)) {
                iconPath = agentConfig.icon;
            } else {
                // 相对路径，相对于 agentDir
                iconPath = path.join(agentDir, agentConfig.icon);
            }

            try {
                // 读取图标文件并转换为 base64
                const iconBuffer = await fs.readFile(iconPath);
                const iconBase64 = iconBuffer.toString('base64');

                // 根据文件扩展名确定 MIME 类型
                const ext = path.extname(iconPath).toLowerCase();
                const mimeTypes: Record<string, string> = {
                    '.png': 'image/png',
                    '.jpg': 'image/jpeg',
                    '.jpeg': 'image/jpeg',
                    '.gif': 'image/gif',
                    '.svg': 'image/svg+xml',
                    '.webp': 'image/webp',
                    '.ico': 'image/x-icon'
                };

                const mimeType = mimeTypes[ext] || 'image/png';

                // 存储为 data URL 格式
                agent.icon = `data:${mimeType};base64,${iconBase64}`;
            } catch (error) {
                console.warn(`Failed to load icon from ${iconPath}:`, error);
                // 图标加载失败不影响代理的其他功能，只记录警告
            }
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
            agent.tools = agentConfig.tools;
        }
        
        // 加载技能
        if (agentConfig.skills && Array.isArray(agentConfig.skills)) {
            agent.skills = agentConfig.skills;
        }

        // 加载子代理
        if (agentConfig.subAgents && Array.isArray(agentConfig.subAgents)) {
            agent.subAgents = agentConfig.subAgents;
        }

        return agent;
    }
}

