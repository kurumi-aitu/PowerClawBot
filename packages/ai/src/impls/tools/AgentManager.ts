import { IAgentManager } from "@/common/src/interfaces/IAgentManager";
import { IAgent } from "@/common/src/interfaces/IAgent";
import { ISkillManager } from "@/common/src/interfaces/ISkillManager";
import { IToolsManager } from "@/common/src/interfaces/IToolsManager";
import { Agent } from "./Agent";
import fs from "node:fs/promises";
import path from "node:path";
import { ILogger, loggerId, PowerClawConfig, powerClawConfigId, skillManagerId, toolsManagerId } from "@xyxandwxx/common";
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


    async loadAgentsToMemory(): Promise<void> {
        const agentsDir = path.join(this.config!.rootDir, 'agents');
        
        try {
            // 检查代理目录是否存在
            const dirExists = await fs.access(agentsDir).then(() => true).catch(() => false);
            if (!dirExists) {
                this.logger?.warn(`Agents directory does not exist: ${agentsDir}`);
                return;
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
}
