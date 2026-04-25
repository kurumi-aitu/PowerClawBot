import { Agent } from "./Agent.js";
import fs from "node:fs/promises";
import path from "node:path";
import { IAgent, IAgentManager, ILogger, ISkillManager, IToolsManager, loggerId, IPowerClawConfig, powerClawConfigId, skillManagerId, toolsManagerId, AgentGroup } from "@xyxandwxx/common";
import { autoWired } from "@xyxandwxx/autofac";

export class AgentManager implements IAgentManager {
    

    /**
     * 代理列表
     */
    public agents: IAgent[] = [];
    /**
     * 禁用的智能体名称列表（内存缓存）
     */
    public disabledAgents: string[] = [];
    /**
     * 智能体组列表
     */
    public groups: AgentGroup[] = [];
    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : IPowerClawConfig | undefined;
    /**
     * 技能管理器
     */
    @autoWired(skillManagerId)
    private skillManager: ISkillManager | undefined;
    /**
     * 工具管理器
     */
    @autoWired(toolsManagerId)
    private toolsManager: IToolsManager | undefined;
    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;
    /**
     * 操作锁，用于保证线程安全
     */
    private operationLock: Promise<void> = Promise.resolve();


    /**
     * 复制默认智能体到目标目录
     * @param targetDir 目标目录
     */
    private async copyDefaultAgents(targetDir: string): Promise<void> {
        // 默认智能体目录位于 ai 包的 default_agents 目录
        const defaultAgentsDir = path.join(__dirname, '..', '..', 'default_agents');

        try {
            // 检查默认智能体目录是否存在
            const defaultDirExists = await fs.access(defaultAgentsDir).then(() => true).catch(() => false);
            if (!defaultDirExists) {
                this.logger?.warn(`默认智能体目录不存在: ${defaultAgentsDir}`);
                return;
            }

            this.logger?.info(`开始复制默认智能体从 ${defaultAgentsDir} 到 ${targetDir}`);

            // 读取默认智能体目录
            const entries = await fs.readdir(defaultAgentsDir, { withFileTypes: true });
            const defaultAgentDirs = entries.filter(entry => entry.isDirectory());

            // 复制每个默认智能体
            for (const agentDir of defaultAgentDirs) {
                const sourcePath = path.join(defaultAgentsDir, agentDir.name);
                const destPath = path.join(targetDir, agentDir.name);

                try {
                    // 递归复制目录
                    await this.copyDirectory(sourcePath, destPath);
                    this.logger?.info(`已复制默认智能体: ${agentDir.name}`);
                } catch (error) {
                    this.logger?.error(`复制默认智能体 ${agentDir.name} 失败: ${error}`);
                }
            }

            this.logger?.info(`默认智能体复制完成，共复制 ${defaultAgentDirs.length} 个智能体`);
        } catch (error) {
            this.logger?.error(`复制默认智能体时出错: ${error}`);
        }
    }

    /**
     * 递归复制目录
     * @param src 源目录
     * @param dest 目标目录
     */
    private async copyDirectory(src: string, dest: string): Promise<void> {
        // 创建目标目录
        await fs.mkdir(dest, { recursive: true });

        // 读取源目录内容
        const entries = await fs.readdir(src, { withFileTypes: true });

        // 复制每个文件/目录
        for (const entry of entries) {
            const srcPath = path.join(src, entry.name);
            const destPath = path.join(dest, entry.name);

            if (entry.isDirectory()) {
                // 递归复制子目录
                await this.copyDirectory(srcPath, destPath);
            } else {
                // 复制文件
                await fs.copyFile(srcPath, destPath);
            }
        }
    }

    async loadAgentsToMemory(): Promise<void> {
        const agentsDir = path.join(this.config!.rootDir, 'agents');

        try {
            // 检查代理目录是否存在
            const dirExists = await fs.access(agentsDir).then(() => true).catch(() => false);
            if (!dirExists) {
                await fs.mkdir(agentsDir, { recursive: true });
                this.logger?.info(`创建代理目录: ${agentsDir}`);
            }

            // 读取代理目录下的所有子目录
            const entries = await fs.readdir(agentsDir, { withFileTypes: true });
            const agentDirs = entries.filter(entry => entry.isDirectory());

            // 如果目录为空，复制默认智能体
            if (agentDirs.length === 0) {
                await this.copyDefaultAgents(agentsDir);
                // 重新读取目录
                const newEntries = await fs.readdir(agentsDir, { withFileTypes: true });
                agentDirs.push(...newEntries.filter(entry => entry.isDirectory()));
            }

            // 加载每个代理
            for (const agentDir of agentDirs) {
                const agentPath = path.join(agentsDir, agentDir.name);
                try {
                    const agent = await Agent.loadAgent(agentPath);
                    this.agents.push(agent);
                } catch (error) {
                    this.logger?.error(`Failed to load agent from ${agentPath}: ${error}`);
                }
            }

            // 读取 agents.json 配置文件，处理禁用的智能体和组信息
            const agentsJsonPath = path.join(agentsDir, 'agents.json');
            try {
                // 检查文件是否存在，不存在则创建
                const fileExists = await fs.access(agentsJsonPath).then(() => true).catch(() => false);
                if (!fileExists) {
                    const emptyConfig = { disabledAgents: [], groups: [] };
                    await fs.writeFile(agentsJsonPath, JSON.stringify(emptyConfig, null, 2), 'utf8');
                    this.logger?.info(`创建空配置文件: ${agentsJsonPath}`);
                }

                const agentsJsonContent = await fs.readFile(agentsJsonPath, 'utf8');
                const agentsConfig = JSON.parse(agentsJsonContent);

                // 缓存禁用列表到内存
                if (agentsConfig.disabledAgents && Array.isArray(agentsConfig.disabledAgents)) {
                    this.disabledAgents = [...agentsConfig.disabledAgents];

                    // 设置智能体的 isEnabled 状态
                    for (const disabledAgentName of this.disabledAgents) {
                        const agent = this.agents.find(a => a.name === disabledAgentName);
                        if (agent) {
                            agent.isEnabled = false;
                            this.logger?.info(`Agent ${disabledAgentName} 已被禁用`);
                        }
                    }
                } else {
                    this.disabledAgents = [];
                }

                // 加载组信息
                if (agentsConfig.groups && Array.isArray(agentsConfig.groups)) {
                    this.groups = [...agentsConfig.groups];
                    this.logger?.info(`加载了 ${this.groups.length} 个智能体组`);
                } else {
                    this.groups = [];
                }
            } catch (error) {
                // 如果文件不存在或解析失败，不影响加载流程
                this.logger?.info(`未找到或无法解析 agents.json: ${error}`);
                this.disabledAgents = [];
                this.groups = [];
            }
        } catch (error) {
            this.logger?.error('Failed to load agents:' + error);
        }
    }

    async getAgent(agentName: string): Promise<IAgent | undefined> {
        const agent = this.agents.find(a => a.name === agentName);
        return agent;
    }

    getEnabledAgents(): IAgent[] {
        return this.agents.filter(agent => agent.isEnabled);
    }

    async createAgent(agent: IAgent): Promise<IAgent> {
        return this.withLock(async () => {
            // 检查是否已存在同名代理
            const existingAgent = this.agents.find(a => a.name === agent.name);
            if (existingAgent) {
                throw new Error(`智能体 ${agent.name} 已存在`);
            }

            // 创建代理目录
            const agentDir = path.join(this.config!.rootDir, 'agents', agent.name);
            await fs.mkdir(agentDir, { recursive: true });

            // 保存 agent.json
            const agentConfig = {
                describe: agent.describe,
                models: agent.models,
                temperature: agent.temperature,
                tools: agent.tools,
                skills: agent.skills,
                subAgents: agent.subAgents,
                icon: agent.icon,
                allowAllAgents: agent.allowAllAgents,
                allowAllTools: agent.allowAllTools,
                allowAllSkills: agent.allowAllSkills,
                knowledgeIds: agent.knowledgeIds,
            };
            const agentJsonPath = path.join(agentDir, 'agent.json');
            await fs.writeFile(agentJsonPath, JSON.stringify(agentConfig, null, 2), 'utf-8');

            // 保存 role.md
            const roleMdPath = path.join(agentDir, 'role.md');
            await fs.writeFile(roleMdPath, agent.systemPrompt || '', 'utf-8');

            // 添加到内存
            this.agents.push(agent);
            this.logger?.info(`Agent created: ${agent.name}`);

            return agent;
        });
    }

    async deleteAgent(agentName: string): Promise<void> {
        return this.withLock(async () => {
            // 从内存中删除
            const index = this.agents.findIndex(a => a.name === agentName);
            if (index !== -1) {
                this.agents.splice(index, 1);
            }

            // 删除文件目录
            const agentDir = path.join(this.config!.rootDir, 'agents', agentName);
            try {
                await fs.rm(agentDir, { recursive: true, force: true });
                this.logger?.info(`Agent deleted: ${agentName}`);
            } catch (error) {
                // 静默处理，即使文件不存在也不报错
                this.logger?.info(`Agent deletion completed: ${agentName}`);
            }
        });
    }

    async updateAgent(agent: IAgent): Promise<IAgent> {
        return this.withLock(async () => {
            // 检查代理是否存在
            const existingIndex = this.agents.findIndex(a => a.name === agent.name);
            if (existingIndex === -1) {
                throw new Error(`Agent not found: ${agent.name}`);
            }

            // 更新文件
            const agentDir = path.join(this.config!.rootDir, 'agents', agent.name);

            // 更新 agent.json
            const agentConfig = {
                describe: agent.describe,
                models: agent.models,
                temperature: agent.temperature,
                tools: agent.tools,
                skills: agent.skills,
                subAgents: agent.subAgents,
                icon: agent.icon,
                allowAllAgents: agent.allowAllAgents,
                allowAllTools: agent.allowAllTools,
                allowAllSkills: agent.allowAllSkills,
                knowledgeIds: agent.knowledgeIds,
            };
            const agentJsonPath = path.join(agentDir, 'agent.json');
            await fs.writeFile(agentJsonPath, JSON.stringify(agentConfig, null, 2), 'utf-8');

            // 更新 role.md
            const roleMdPath = path.join(agentDir, 'role.md');
            await fs.writeFile(roleMdPath, agent.systemPrompt || '', 'utf-8');

            // 更新内存中的对象属性，而不是直接替换对象
            const existingAgent = this.agents[existingIndex];
            existingAgent.describe = agent.describe;
            existingAgent.models = agent.models;
            existingAgent.temperature = agent.temperature;
            existingAgent.tools = agent.tools;
            existingAgent.skills = agent.skills;
            existingAgent.subAgents = agent.subAgents;
            existingAgent.icon = agent.icon;
            existingAgent.systemPrompt = agent.systemPrompt;
            existingAgent.allowAllAgents = agent.allowAllAgents;
            existingAgent.allowAllTools = agent.allowAllTools;
            existingAgent.allowAllSkills = agent.allowAllSkills;
            existingAgent.knowledgeIds = agent.knowledgeIds;
            this.logger?.info(`Agent updated: ${agent.name}`);

            return existingAgent;
        });
    }

    /**
     * 修改智能体状态
     * @param agentName 智能体名称
     * @param isEnabled 是否启用
     * @returns 
     */
    private modifyState(agentName : string, isEnabled : boolean) : Promise<void> {
        return this.withLock(async () => {
            // 查找智能体
            const agent = this.agents.find(a => a.name === agentName);
            if (!agent) {
                throw new Error(`Agent not found: ${agentName}`);
            }

            // 设置为禁用状态
            agent.isEnabled = isEnabled;
            
            if(isEnabled && this.disabledAgents.includes(agentName)) {
                this.disabledAgents = this.disabledAgents.filter(name => name !== agentName);
            } else if(!isEnabled && !this.disabledAgents.includes(agentName)) {
                this.disabledAgents.push(agentName);
            }

            // 更新配置文件
            const agentsDir = path.join(this.config!.rootDir, 'agents');
            const agentsJsonPath = path.join(agentsDir, 'agents.json');

            // 使用内存中的禁用列表更新配置文件
            const agentsConfig = {
                disabledAgents: this.disabledAgents
            };

            // 写回文件
            await fs.writeFile(agentsJsonPath, JSON.stringify(agentsConfig, null, 2), 'utf8');
            this.logger?.info(`Agent ${agentName} 已被禁用并更新配置文件`);
        });
    }

    async disableAgent(agentName: string): Promise<void> {
        return this.modifyState(agentName, false);
    }

    async enableAgent(agentName: string): Promise<void> {
        return this.modifyState(agentName, true);
    }

    /**
     * 使用锁执行操作，保证线程安全
     */
    private async withLock<T>(operation: () => Promise<T>): Promise<T> {
        const previousLock = this.operationLock;
        let resolveLock: () => void;
        this.operationLock = new Promise(resolve => {
            resolveLock = resolve;
        });

        try {
            await previousLock;
            return await operation();
        } finally {
            resolveLock!();
        }
    }

    /**
     * 获取智能体的子智能体
     * @param agentInfo 智能体名称或智能体对象
     * @returns 子智能体列表或空数组
     * @param agentInfo 智能体名称或智能体对象
     */
    public async getSubAgents(agentInfo: string | IAgent): Promise<IAgent[]> {
        const agent = typeof agentInfo === 'string' ? (await this.getAgent(agentInfo)) : agentInfo;

        if(!agent) {
            throw new Error(`没有找到智能体: ${agentInfo}`);
        }

        // 如果允许调用所有子智能体，返回所有启用的智能体
        if(agent.allowAllAgents) {
            return this.getEnabledAgents();
        }
        // 如果没有配置子智能体列表，返回空数组
        if(!agent.subAgents) {
            return [];
        }
        const ags : IAgent[] = []
        await Promise.all(agent.subAgents.map(async (subAgentName) => {
            try{
                const subAgent = await this.getAgent(subAgentName);
                if(subAgent) {
                    ags.push(subAgent);
                }
            } catch(error){
                this.logger?.error(`获取子智能体 ${subAgentName} 时出错: ${error}`);
            }
        }))
        return ags;
    }

    /**
     * 获取所有智能体组
     */
    getGroups(): AgentGroup[] {
        return [...this.groups];
    }

    /**
     * 保存组信息到配置文件
     */
    private async saveGroups(): Promise<void> {
        const agentsDir = path.join(this.config!.rootDir, 'agents');
        const agentsJsonPath = path.join(agentsDir, 'agents.json');

        // 读取现有配置
        let config: any = {};
        try {
            const content = await fs.readFile(agentsJsonPath, 'utf8');
            config = JSON.parse(content);
        } catch (error) {
            // 文件不存在或解析失败，使用空配置
        }

        // 更新组信息
        config.groups = this.groups;

        // 写回文件
        await fs.writeFile(agentsJsonPath, JSON.stringify(config, null, 2), 'utf8');
    }

    /**
     * 创建智能体组
     * @param name 组名称
     * @param describe 组描述
     * @param entryAgent 入口智能体名称
     */
    async createGroup(name: string, describe?: string, entryAgent?: string): Promise<AgentGroup> {
        return this.withLock(async () => {
            // 检查组是否已存在
            if (this.groups.some(g => g.name === name)) {
                throw new Error(`组 ${name} 已存在`);
            }

            const group: AgentGroup = {
                name,
                members: [],
                describe,
                entryAgent: entryAgent || ''
            };

            this.groups.push(group);
            await this.saveGroups();

            this.logger?.info(`Group created: ${name}`);
            return group;
        });
    }

    /**
     * 删除智能体组
     * @param name 组名称
     */
    async deleteGroup(name: string): Promise<void> {
        return this.withLock(async () => {
            const index = this.groups.findIndex(g => g.name === name);
            if (index === -1) {
                throw new Error(`Group not found: ${name}`);
            }

            this.groups.splice(index, 1);
            await this.saveGroups();

            this.logger?.info(`Group deleted: ${name}`);
        });
    }

    /**
     * 修改组名称
     * @param oldName 原组名称
     * @param newName 新组名称
     */
    async renameGroup(oldName: string, newName: string): Promise<AgentGroup> {
        return this.withLock(async () => {
            // 检查组是否存在
            const group = this.groups.find(g => g.name === oldName);
            if (!group) {
                throw new Error(`Group not found: ${oldName}`);
            }

            // 检查新名称是否已被使用
            if (oldName !== newName && this.groups.some(g => g.name === newName)) {
                throw new Error(`组 ${newName} 已存在`);
            }

            group.name = newName;
            await this.saveGroups();

            this.logger?.info(`Group renamed: ${oldName} -> ${newName}`);
            return group;
        });
    }

    /**
     * 更新智能体组信息
     * @param name 组名称
     * @param updates 更新的字段
     */
    async updateGroup(name: string, updates: Partial<Pick<AgentGroup, 'name' | 'describe' | 'entryAgent'>>): Promise<AgentGroup> {
        return this.withLock(async () => {
            const group = this.groups.find(g => g.name === name);
            if (!group) {
                throw new Error(`Group not found: ${name}`);
            }

            // 检查新名称是否已被使用
            if (updates.name && updates.name !== name && this.groups.some(g => g.name === updates.name)) {
                throw new Error(`组 ${updates.name} 已存在`);
            }

            if (updates.name) {
                group.name = updates.name;
            }
            if (updates.describe !== undefined) {
                group.describe = updates.describe;
            }
            if (updates.entryAgent !== undefined) {
                group.entryAgent = updates.entryAgent;
            }

            await this.saveGroups();

            this.logger?.info(`Group updated: ${name}`);
            return group;
        });
    }

    /**
     * 添加成员到组
     * @param groupName 组名称
     * @param agentName 智能体名称
     */
    async addMemberToGroup(groupName: string, agentName: string): Promise<AgentGroup> {
        return this.withLock(async () => {
            // 检查组是否存在
            const group = this.groups.find(g => g.name === groupName);
            if (!group) {
                throw new Error(`Group not found: ${groupName}`);
            }

            // 检查智能体是否存在
            const agent = this.agents.find(a => a.name === agentName);
            if (!agent) {
                throw new Error(`Agent not found: ${agentName}`);
            }

            // 检查是否已在组中
            if (group.members.includes(agentName)) {
                throw new Error(`Agent ${agentName} 已在组 ${groupName} 中`);
            }

            group.members.push(agentName);
            await this.saveGroups();

            this.logger?.info(`Agent ${agentName} added to group ${groupName}`);
            return group;
        });
    }

    /**
     * 从组中移除成员
     * @param groupName 组名称
     * @param agentName 智能体名称
     */
    async removeMemberFromGroup(groupName: string, agentName: string): Promise<AgentGroup> {
        return this.withLock(async () => {
            // 检查组是否存在
            const group = this.groups.find(g => g.name === groupName);
            if (!group) {
                throw new Error(`Group not found: ${groupName}`);
            }

            // 检查成员是否在组中
            const memberIndex = group.members.indexOf(agentName);
            if (memberIndex === -1) {
                throw new Error(`Agent ${agentName} 不在组 ${groupName} 中`);
            }

            group.members.splice(memberIndex, 1);
            await this.saveGroups();

            this.logger?.info(`Agent ${agentName} removed from group ${groupName}`);
            return group;
        });
    }

    /**
     * 获取指定组的所有成员
     * @param groupName 组名称
     */
    async getGroupMembers(groupName: string): Promise<string[]> {
        const group = this.groups.find(g => g.name === groupName);
        if (!group) {
            throw new Error(`Group not found: ${groupName}`);
        }

        return [...group.members];
    }

    /**
     * 从目录添加智能体
     * @param dir 智能体目录
     */
    async addByDir(dir: string): Promise<void> {
        return this.withLock(async () => {
            // 读取智能体名称（目录名）
            const agentName = path.basename(dir);

            // 检查是否存在同名智能体
            const existingAgent = this.agents.find(a => a.name === agentName);
            if (existingAgent) {
                throw new Error(`智能体 ${agentName} 已存在`);
            }

            // 目标目录
            const agentsDir = path.join(this.config!.rootDir, 'agents');
            const targetDir = path.join(agentsDir, agentName);

            // 复制目录
            await this.copyDirectory(dir, targetDir);

            // 加载智能体到内存
            const agent = await Agent.loadAgent(targetDir);
            this.agents.push(agent);

            this.logger?.info(`Agent added from directory: ${agentName}`);
        });
    }

}
