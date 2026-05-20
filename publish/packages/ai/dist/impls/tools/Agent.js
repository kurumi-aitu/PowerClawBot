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
export class Agent {
    /**
     * 代理图标
     */
    icon;
    /**
     * 代理名称
     */
    name = '';
    /**
     * 描述
     */
    describe = '';
    /**
     * 系统提示
     */
    systemPrompt = '';
    /**
     * 是否启用
     */
    isEnabled = true;
    /**
     * 工具
     */
    tools;
    /**
     * 技能
     */
    skills;
    /**
     * 代理模型
     */
    models;
    /**
     * 代理子代理
     */
    subAgents;
    /**
     * 代理温度
     */
    temperature;
    /**
     * 是否允许调用所有子智能体
     */
    allowAllAgents;
    /**
     * 是否允许调用所有工具
     */
    allowAllTools;
    /**
     * 是否允许调用所有技能
     */
    allowAllSkills;
    /**
     * 代理允许访问的知识库ID列表
     */
    knowledgeIds;
    /**
     * 代理目录
     */
    baseDir;
    constructor(agentDir) {
        this.baseDir = agentDir;
    }
    /**
     * 加载代理
     * @param agentDir 代理目录
     * @param skillManager 技能管理器
     * @param toolsManager 工具管理器
     */
    static async loadAgent(agentDir) {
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
        // 加载 allowAll 字段，设置默认值
        agent.allowAllAgents = agentConfig.allowAllAgents ?? false;
        agent.allowAllTools = agentConfig.allowAllTools ?? true;
        agent.allowAllSkills = agentConfig.allowAllSkills ?? true;
        // 加载知识库配置
        if (agentConfig.knowledgeIds && Array.isArray(agentConfig.knowledgeIds)) {
            agent.knowledgeIds = agentConfig.knowledgeIds;
        }
        return agent;
    }
    saveNoteBook(content) {
    }
}
