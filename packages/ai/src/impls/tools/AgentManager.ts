import { Agent } from "./Agent";
import fs from "node:fs/promises";
import path from "node:path";
import { IAgent, IAgentManager, ILogger, ISkillManager, IToolsManager, loggerId, PowerClawConfig, powerClawConfigId, skillManagerId, toolsManagerId } from "@xyxandwxx/common";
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
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;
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

            // 读取 agents.json 配置文件，处理禁用的智能体
            const agentsJsonPath = path.join(agentsDir, 'agents.json');
            try {
                // 检查文件是否存在，不存在则创建
                const fileExists = await fs.access(agentsJsonPath).then(() => true).catch(() => false);
                if (!fileExists) {
                    const emptyConfig = { disabledAgents: [] };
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
            } catch (error) {
                // 如果文件不存在或解析失败，不影响加载流程
                this.logger?.info(`未找到或无法解析 agents.json: ${error}`);
                this.disabledAgents = [];
            }
        } catch (error) {
            this.logger?.error('Failed to load agents:' + error);
        }
    }

    async getAgent(agentName: string): Promise<IAgent> {
        const agent = this.agents.find(a => a.name === agentName);
        if (!agent) {
            throw new Error(`Agent not found: ${agentName}`);
        }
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
            const subAgent = await this.getAgent(subAgentName);
            if(subAgent) {
                ags.push(subAgent);
            }
        }))
        return ags;
    }

    /**
     * 获取智能体的记忆文件内容
     * @param agentInfo 智能体名称或智能体对象
     * @param agentWorkspace 智能体的工作空间
     * @returns 智能体的记忆文件内容
     */
    public async getAgentMemory(agentInfo: string | IAgent, agentWorkspace : string): Promise<string> {
        const agent = typeof agentInfo === 'string' ? (await this.getAgent(agentInfo)) : agentInfo;
        if(!agent) {
            throw new Error(`没有找到智能体: ${agentInfo}`);
        }
        const memoryPath = path.join(agentWorkspace, 'memory.md');
        try {
            return await fs.readFile(memoryPath, 'utf8');
        } catch (error) {
            return '暂无记忆内容';
        }
    }
}
