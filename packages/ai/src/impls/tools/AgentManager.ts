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
                    const agent = await Agent.loadAgent(agentPath, this.skillManager!, this.toolsManager!);
                    this.agents.push(agent);
                } catch (error) {
                    this.logger?.error(`Failed to load agent from ${agentPath}: ${error}`);
                }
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
                tools: agent.tools?.map(t => t.name) || [],
                skills: agent.skills?.map(s => s.name) || []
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
                tools: agent.tools?.map(t => t.name) || [],
                skills: agent.skills?.map(s => s.name) || []
            };
            const agentJsonPath = path.join(agentDir, 'agent.json');
            await fs.writeFile(agentJsonPath, JSON.stringify(agentConfig, null, 2), 'utf-8');

            // 更新 role.md
            const roleMdPath = path.join(agentDir, 'role.md');
            await fs.writeFile(roleMdPath, agent.systemPrompt || '', 'utf-8');

            // 更新内存
            this.agents[existingIndex] = agent;
            this.logger?.info(`Agent updated: ${agent.name}`);

            return agent;
        });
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
}
